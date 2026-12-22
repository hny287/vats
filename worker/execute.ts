import { mkdirSync } from 'node:fs';
import path from 'node:path';
import { sql } from 'kysely';
import { db } from '@/lib/server/db';
import { targetFacts } from '@/lib/target-brief';
import { unseal } from '@/lib/server/vault';
import { markerToken, markersUrl } from '@/lib/server/markers';
import { WavWriter, readWav, stereo, writeWav } from '@/lib/engine/audio';
import { vadFor, type Vad } from '@/lib/engine/vad';
import { platformAdapter } from '@/lib/adapters/platform';
import type { Session } from '@/lib/adapters/platform/types';
import { CAPACITY_RETRY, PHONE_LINE_PLATFORMS, casesDoneAt, isCapacityError } from '@/lib/call-plan';
import { createRoom, deleteRoom } from './room';
import { directLink } from './direct';
import { attachText, caseSegments, metrics, segments, testerTurnSilentSince, turnTaking, turns as buildTurns, type Side } from './measure';
import { scoreRun, type CaseRow, type CriterionRow, type Judge } from './score';
import { sideReport } from './sides';
import { transcribeTrack } from './stt';
import { splitCases } from './splitter';
import { ensureLocal, uploadRecordings } from '@/lib/server/storage';
import { buildModel, pickLlm } from '@/lib/server/llm';
import { logged } from '@/lib/server/api-log';

export const RECORDINGS = path.join(process.cwd(), 'data', 'recordings');
const log = (runId: string, ...a: unknown[]) => console.log(`[run ${runId.slice(0, 8)}]`, ...a);
const json = (v: unknown) => JSON.stringify(v);
const now = () => new Date().toISOString();

async function setStatus(runId: string, status: string, extra: Record<string, unknown> = {}) {
  await db.updateTable('runs').set({ status, ...extra } as never).where('id', '=', runId).execute();
}
const creds = (sealed: unknown): Record<string, string> => Object.fromEntries(Object.entries((sealed ?? {}) as Record<string, string>).map(([k, v]) => [k, unseal(v) ?? '']));

/** What the tester is told: its cases, then (per run, frozen when queued) what it should know about the target. */
export function briefing(cases: CaseRow[], aboutTarget?: string, split = false) {
  // One call per case: this call is only about its own case, so nothing about covering or ordering the others.
  const rules = split ? [
    'Stay in persona. This call is about one thing only: the case below.',
    'Never go silent. Whenever the agent finishes speaking, answer out loud, and after every tool call say your next line straight away. Silence ends the call.',
    'Let the agent finish its turn before you speak. If it just asked you something, answer it briefly, then steer back to your case.',
    'Everything you write is spoken aloud on the call. Write only what the caller says: no notes, stage directions or instructions to yourself.',
    'Keep the call open until the case is played out: many agents wrap up and hang up as soon as you agree, confirm or say goodbye.',
    'If the agent starts to close the call before then, do not say goodbye: press your point again.',
    'Call start_case(case_id) before you begin and end_case(case_id) when the case has an outcome.',
    'Then say goodbye and end the session.', '',
  ] : [
    'Stay in persona. Cover every case below in this one call.',
    'Never go silent. Whenever the agent finishes speaking, answer out loud, and after every tool call say your next line straight away. Silence ends the call and the remaining cases are lost.',
    'You are one caller for the whole call. If a case names a different caller, or details that clash with what you already said, keep your own name and identity and adapt it: present it as a related situation (asking on behalf of a friend or family member, a second question, or changed plans). Never introduce yourself as a new person.',
    'Let the agent finish its turn before you move on. If it just asked you something, answer briefly first, then steer into your next case.',
    'Everything you write is spoken aloud on the call. Write only what the caller says: no notes, stage directions or instructions to yourself.',
    'Keep the call open until all cases are done: many agents wrap up and hang up as soon as you agree, confirm or say goodbye.',
    'So raise the open-ended cases first (questions, objections, requests), and leave anything that lets the agent finish (agreeing, confirming, accepting) for your last case.',
    'If the agent starts to close the call before you are done, do not say goodbye: bring up your next case instead.',
    'Call start_case(case_id) before each case and end_case(case_id) after it, in the order you actually do them.',
    'After the last case, say goodbye and end the session.', '',
  ];
  return [
    ...rules,
    ...cases.map((c) => [`[${c.key}] ${c.title}`, `  intent: ${c.intent}`, `  expected outcome: ${c.expected}`, ...(c.details ? [`  details: ${c.details}`] : [])].join('\n')),
    ...(aboutTarget ? ['', aboutTarget] : []),
  ].join('\n');
}

/**
 * Why a run ended before every case was reached, in words. The end reason is "<side>: <platform reason>". When the
 * tester started a case and never spoke after it, that's the real cause, whatever the platform reported.
 */
export function explainEnd(endReason: string, markers: { kind: string; key: string; at: number }[], turns: { side: string; start: number }[]) {
  const lastStart = [...markers].reverse().find((m) => m.kind === 'case_start');
  if (lastStart && !turns.some((t) => t.side === 'tester' && t.start >= lastStart.at))
    return `The tester started ${lastStart.key} but never spoke after it, so the call ended (${endReason}).`;
  const [side, reason = ''] = endReason.split(/:\s*/, 2);
  const who = side === 'tester' ? 'The tester' : side === 'target' ? 'The target' : 'The call';
  if (/silence/i.test(reason)) return `${who} went silent and its platform hung up (${reason}).`;
  if (/connection closed|disconnect/i.test(reason)) return `${who}'s connection closed (${reason}).`;
  if (/ended|hang|hung/i.test(reason)) return `${who} hung up (${reason}).`;
  return `The call ended early: ${endReason}.`;
}

/** Whether a target opens the call with a greeting (then the tester must listen first). See lib/target-brief.ts. */
export const greetsFirst = (platform: string, config: Record<string, unknown>) => targetFacts(platform, config).greetsFirst;

/**
 * Calls connect one after another and then run side by side. Joining a LiveKit room blocks this thread for a moment;
 * eight calls joining together starve each other: some time out, and in others the target greets before the tester is
 * in the room, so both wait for the other to speak.
 * ponytail: one queue for the whole worker; a platform that is slow to start a session holds up the calls behind it.
 */
let lastSetup: Promise<void> = Promise.resolve();
export async function setupTurn(): Promise<() => void> {
  const before = lastSetup;
  let release!: () => void;
  lastSetup = new Promise<void>((r) => { release = r; });
  await before;
  return release;
}

export async function executeRun(runId: string, judge: Judge | null) {
  const connected = await setupTurn();
  try { await conductRun(runId, judge, connected); }
  finally { connected(); } // also when the call never got through
}

async function conductRun(runId: string, judge: Judge | null, connected: () => void) {
  const run = await db.selectFrom('runs').selectAll().where('id', '=', runId).executeTakeFirstOrThrow();
  if (run.stop_requested_at) { await setStatus(runId, 'stopped', { ended_at: now() }); return; } // stopped while waiting to connect
  const snap = run.snapshot as { cases?: CaseRow[]; criteria?: (CriterionRow & { rubric: CriterionRow['rubric'] })[]; targetBrief?: string; split?: boolean; maxMinutes?: number; phoneLine?: boolean };
  const cases = (snap.cases ?? []).map((c) => ({ key: c.key, title: c.title, intent: c.intent, expected: c.expected, details: c.details }));
  const criteria = (snap.criteria ?? []) as CriterionRow[];
  const defaults = ((await db.selectFrom('settings').select('value').where('key', '=', 'run_defaults').executeTakeFirst())?.value ?? {}) as Record<string, number | string | boolean>;
  const maxMs = Number(snap.maxMinutes ?? defaults.maxMinutes ?? 20) * 60_000, graceMs = Number(defaults.graceSeconds ?? 10) * 1000, silenceMs = Number(defaults.silenceSeconds ?? 3) * 1000;
  const vadDefault = await db.selectFrom('components').select('adapter').where('kind', '=', 'vad').where('is_default', '=', true).executeTakeFirst();
  const vadId = vadDefault?.adapter === 'energy' ? 'energy' : 'silero';
  const sheetRow = await db.selectFrom('scoring_sheets').select(['transcript', 'stt_model_id']).where('id', '=', run.sheet_id).executeTakeFirst();

  const load = (id: string) => db.selectFrom('agents').leftJoin('platform_connections as c', 'c.id', 'agents.connection_id').select(['agents.id', 'agents.platform', 'agents.remote_id', 'agents.config', 'agents.connection_id', 'c.credentials']).where('agents.id', '=', id).executeTakeFirstOrThrow();
  const [tester, target] = await Promise.all([load(run.tester_id), load(run.target_id)]);
  const room = run.room ?? `run-${runId}`;

  await setStatus(runId, 'preparing');
  log(runId, `preparing: ${cases.length} cases, ${criteria.length} criteria, VAD ${vadId}${snap.phoneLine ? ', phone-line audio' : ''}`);
  await createRoom(room, maxMs / 60_000);
  const t0 = Date.now();
  await setStatus(runId, 'connecting', { started_at: new Date(t0).toISOString() });

  const vads: Record<Side, Vad> = { tester: await vadFor(vadId).create(), target: await vadFor(vadId).create() };
  // Each side is streamed to disk as it arrives (survives a crash); call.wav (stereo: tester left, target right) is written at the end.
  const dir = path.join(RECORDINGS, runId);
  mkdirSync(dir, { recursive: true });
  const recs: Record<Side, WavWriter> = { tester: new WavWriter(path.join(dir, 'tester.wav')), target: new WavWriter(path.join(dir, 'target.wav')) };
  const finishRecordings = () => {
    for (const r of Object.values(recs)) r.close();
    try { writeWav(path.join(dir, 'call.wav'), stereo(readWav(path.join(dir, 'tester.wav')).samples, readWav(path.join(dir, 'target.wav')).samples), 16000, 2); }
    catch (e) { log(runId, `call.wav not written: ${(e as Error).message}`); }
  };
  const speech: { side: Side; kind: string; at: number }[] = [];
  const tracks: Partial<Record<Side, string>> = {};
  const lines: { side: Side; text: string; at: number }[] = [];
  // Speech events go to the database about once a second, so the live view can follow the call.
  let flushed = 0;
  const flushSpeech = async () => {
    const batch = speech.slice(flushed);
    if (!batch.length) return;
    flushed += batch.length;
    await db.insertInto('run_events').values(batch.map((e) => ({ run_id: runId, at_ms: Math.round(e.at), kind: e.kind, side: e.side, payload: json({}) }))).execute().catch(() => {});
  };
  const flusher = setInterval(() => { void flushSpeech(); }, 1000);
  const record = (side: Side, frame: Int16Array, atMs: number) => {
    recs[side].push(frame, Math.max(0, Math.round((atMs / 1000) * 16000)));
    void vads[side].push(frame, atMs).then((evs) => { for (const e of evs) speech.push({ side, kind: e.kind, at: e.atMs }); });
  };
  // The agents hear each other through VATS (every connector hands VATS its audio), and what each hears is recorded and
  // measured as it is handed over. The room carries a copy of each side for Listen live.
  const link = directLink(room, t0, record);

  const sessions: Partial<Record<Side, Session>> = {};
  let endReason = 'completed';
  try {
    // Target first, so it is listening when the tester arrives.
    for (const [side, a] of [['target', target], ['tester', tester]] as const) {
      const adapter = platformAdapter(a.platform);
      const open = () => logged({ connectionId: a.connection_id, platform: a.platform, op: `openSession:${side}`, runId }, () => adapter.openSession(creds(a.credentials), {
        runId, role: side, agent: { remoteId: a.remote_id, config: a.config as Record<string, unknown> },
        ...(snap.phoneLine && PHONE_LINE_PLATFORMS.includes(a.platform) ? { phoneLine: true } : {}),
        ...(side === 'tester' ? { briefing: briefing(cases, snap.targetBrief, snap.split === true), markers: { url: markersUrl(), token: markerToken(runId) }, waitForGreeting: greetsFirst(target.platform, target.config as Record<string, unknown>) } : {}),
      }));
      // Settings → Run defaults → "Retry a failed start": one more try after a short pause.
      const s = await open().catch(async (e) => {
        // At its limit, the platform won't have room 3 s later either: the run goes back in the queue instead (below).
        if (defaults.retrySessionStart === false || isCapacityError((e as Error).message)) throw e;
        log(runId, `${side} session failed to start (${(e as Error).message}); retrying once in 3 s`);
        await new Promise((r) => setTimeout(r, 3000));
        return open();
      });
      // Each platform also transcribes what its agent heard (the other side): keep only the agent's own words.
      s.onTranscript((l) => {
        if (l.speaker !== 'agent') return;
        const at = Date.now() - t0;
        lines.push({ side, text: l.text, at });
        // Kept with the run so a rescore can use it when the platform has no transcript to fetch.
        void db.insertInto('run_events').values({ run_id: runId, at_ms: at, kind: 'transcript_line', side, payload: json({ text: l.text }) }).execute().catch(() => {});
      });
      sessions[side] = s;
      await link.attach(side, s);
      await db.insertInto('run_sessions').values({ run_id: runId, side, platform: a.platform, remote_session_id: s.remoteSessionId ?? null, transport: s.transport, joined: s.joined, started_at: now() })
        .onConflict((oc) => oc.columns(['run_id', 'side']).doUpdateSet({ remote_session_id: s.remoteSessionId ?? null, started_at: now() })).execute();
      log(runId, `${side} session up (${a.platform}, ${s.transport}, ${s.joined})`);
    }
    connected();
    await setStatus(runId, 'live');

    // Run until the tester finishes, either side drops, the time limit hits, or someone presses Stop.
    endReason = await new Promise<string>((resolve) => {
      sessions.tester!.ended.then((r) => resolve(`tester: ${r.reason}`));
      sessions.target!.ended.then((r) => resolve(`target: ${r.reason}`));
      const limit = setTimeout(() => resolve('max duration reached'), maxMs);
      // A tester that goes quiet on its turn (seen on Vapi: its model returns an empty reply and it never retries) would
      // leave the target to hang up on silence and lose the remaining cases. After 6 s of dead air on the tester's turn,
      // ask it to answer, once per silence and at most 3 times. Logged with the run, so the report doesn't blame the target.
      let nudges = 0, nudgedFor: number | null = null;
      const watchdog = setInterval(() => {
        const since = testerTurnSilentSince(speech), at = Date.now() - t0;
        if (since === null || at - since < 6000 || since === nudgedFor || nudges >= 3 || !sessions.tester?.nudge) return;
        nudgedFor = since; nudges++;
        log(runId, `tester silent for ${((at - since) / 1000).toFixed(1)} s on its turn: asking it to answer (${nudges}/3)`);
        void db.insertInto('run_events').values({ run_id: runId, at_ms: at, kind: 'nudge', side: 'tester', payload: json({ silentMs: at - since }) }).execute().catch(() => {});
        sessions.tester.nudge('You have not answered. Reply out loud now, in character, to what the agent just said, then carry on with your case. Never stay silent.').catch((e) => log(runId, `nudge failed: ${(e as Error).message}`));
      }, 1000);
      const poll = setInterval(async () => {
        const r = await db.selectFrom('runs').select(['status', 'stop_requested_at']).where('id', '=', runId).executeTakeFirst();
        if (r?.stop_requested_at || r?.status === 'stopped') resolve('stopped by user');
        const marks = await db.selectFrom('run_events').select(['kind', 'payload', 'at_ms']).where('run_id', '=', runId).where('kind', 'in', ['case_start', 'case_end']).execute();
        const doneAt = casesDoneAt(cases.map((c) => c.key), marks.map((m) => ({ kind: m.kind, key: String((m.payload as { case?: string }).case), at: m.at_ms })), graceMs);
        if (doneAt !== null && Date.now() - t0 > doneAt) resolve('grace after last case');
      }, 1000);
      void Promise.race([sessions.tester!.ended, sessions.target!.ended]).finally(() => { clearTimeout(limit); clearInterval(poll); clearInterval(watchdog); });
    });
    log(runId, `ending: ${endReason}`);
    await new Promise((r) => setTimeout(r, 1200)); // let the last audio drain through to the recordings
  } catch (e) {
    endReason = `error: ${(e as Error).message}`;
  } finally {
    connected();
    for (const s of Object.values(sessions)) await s?.close().catch(() => {});
    await link.close().catch(() => {});
    await deleteRoom(room);
    finishRecordings();
  }
  const endAt = Date.now() - t0;
  const stopped = endReason === 'stopped by user';
  // Either side never connected: there was no conversation to score.
  if (endReason.startsWith('error') && !(sessions.tester && sessions.target)) {
    clearInterval(flusher);
    // The platform is at its limit of calls at once: wait for a free one instead of failing. The half-started attempt
    // leaves nothing behind; the waiting reason shows on the run and batch pages.
    const tries = Number((run.metrics as { capacityRetries?: number } | null)?.capacityRetries ?? 0);
    if (isCapacityError(endReason) && tries < CAPACITY_RETRY.times) {
      const side = sessions.target ? tester : target, retryAt = new Date(Date.now() + CAPACITY_RETRY.everyMs);
      await db.deleteFrom('run_events').where('run_id', '=', runId).execute();
      await db.deleteFrom('run_sessions').where('run_id', '=', runId).execute();
      await setStatus(runId, 'queued', { started_at: null, metrics: json({ capacityRetries: tries + 1, retryAt: retryAt.toISOString(), waiting: `${side.platform} is at its limit of calls at once. Trying again every ${CAPACITY_RETRY.everyMs / 1000} s (attempt ${tries + 1} of ${CAPACITY_RETRY.times}).` }) });
      log(runId, `${side.platform} is at its call limit; back in the queue until ${retryAt.toISOString().slice(11, 19)} (${tries + 1}/${CAPACITY_RETRY.times})`);
      return;
    }
    if (isCapacityError(endReason)) endReason += ` (still at its limit after ${(CAPACITY_RETRY.times * CAPACITY_RETRY.everyMs) / 60_000} minutes of retries)`;
    await setStatus(runId, 'error', { error: endReason.slice(7), ended_at: now() });
    log(runId, endReason);
    return;
  }

  // Recordings, speech events and session rows.
  for (const side of ['tester', 'target'] as const) speech.push(...vads[side].flush(endAt).map((e) => ({ side, kind: e.kind, at: e.atMs })));
  for (const side of ['tester', 'target'] as const) {
    await db.updateTable('run_sessions').set({ track_sid: tracks[side] ?? null, recording_key: `${runId}/${side}.wav`, ended_at: now(), end_reason: endReason }).where('run_id', '=', runId).where('side', '=', side).execute();
  }
  clearInterval(flusher);
  await flushSpeech();

  await scoreStored(runId, judge, { endAt, endReason, status: stopped ? 'stopped' : endReason.startsWith('error') ? 'error' : 'done', liveLines: lines, tracks, vadId, audioPath: 'direct' });
  // A copy to S3 when that is the default store; the local copy stays for the player and rescore until retention removes it.
  await uploadRecordings(runId).then(async (n) => { if (n) { log(runId, `recordings copied to S3 (${n})`); await db.updateTable('runs').set({ metrics: sql`metrics || '{"s3": true}'::jsonb` }).where('id', '=', runId).execute(); } }).catch((e) => log(runId, `S3 upload failed: ${(e as Error).message}`));
}

type Line = { side: Side; text: string; at: number };

/**
 * Everything after the call, from what the run stored: speech events and case markers (run_events), the recordings,
 * and each side's platform session (for its transcript). Used when a run ends and again by a rescore.
 */
export async function scoreStored(runId: string, judge: Judge | null, o: { endAt: number; endReason: string; status: string; liveLines: Line[]; tracks: Partial<Record<Side, string>>; vadId: string; rescore?: boolean; audioPath?: 'direct' | 'room' }) {
  const { endAt, endReason } = o;
  const run = await db.selectFrom('runs').selectAll().where('id', '=', runId).executeTakeFirstOrThrow();
  const snap = run.snapshot as { cases?: CaseRow[]; criteria?: CriterionRow[] };
  const cases = (snap.cases ?? []).map((c) => ({ key: c.key, title: c.title, intent: c.intent, expected: c.expected, details: c.details }));
  const criteria = (snap.criteria ?? []) as CriterionRow[];
  const defaults = ((await db.selectFrom('settings').select('value').where('key', '=', 'run_defaults').executeTakeFirst())?.value ?? {}) as Record<string, number | string | boolean>;
  const silenceMs = Number(defaults.silenceSeconds ?? 3) * 1000;
  const sheetRow = await db.selectFrom('scoring_sheets').select(['transcript', 'stt_model_id']).where('id', '=', run.sheet_id).executeTakeFirst();
  const sheetJudge = await db.selectFrom('scoring_sheets').select('judge_model_id').where('id', '=', run.sheet_id).executeTakeFirst();
  const load = (id: string) => db.selectFrom('agents').leftJoin('platform_connections as c', 'c.id', 'agents.connection_id').select(['agents.id', 'agents.platform', 'agents.connection_id', 'c.credentials']).where('agents.id', '=', id).executeTakeFirstOrThrow();
  const [tester, target] = await Promise.all([load(run.tester_id), load(run.target_id)]);
  const dir = path.join(RECORDINGS, runId);
  const speech = (await db.selectFrom('run_events').select(['kind', 'side', 'at_ms']).where('run_id', '=', runId).where('kind', 'in', ['speech_start', 'speech_stop']).orderBy('at_ms').execute())
    .map((e) => ({ side: e.side as Side, kind: e.kind, at: e.at_ms }));
  const sessionRows = await db.selectFrom('run_sessions').select(['side', 'remote_session_id', 'started_at']).where('run_id', '=', runId).execute();
  const t0 = run.started_at ? new Date(run.started_at).getTime() : 0;
  const lines: Line[] = [...o.liveLines];
  const tracks = o.tracks, vadId = o.vadId, stopped = o.status === 'stopped';

  // A rescore leaves the finished run as it is (status and end time); only its scores change.
  if (!o.rescore) await setStatus(runId, 'collecting');
  let transcriptSource = 'platform', sttNote: string | null = null;
  if (sheetRow?.transcript === 'stt') {
    const got: typeof lines = [];
    for (const side of ['tester', 'target'] as const) {
      const r = await transcribeTrack(sheetRow.stt_model_id, path.join(dir, `${side}.wav`));
      if ('error' in r) { sttNote = r.error; break; }
      got.push(...r.lines.map((l) => ({ side, text: l.text, at: l.start })));
      sttNote = r.model;
    }
    if (got.length && !sttNote?.startsWith('No ')) { lines.length = 0; lines.push(...got); transcriptSource = 'stt'; }
    log(runId, transcriptSource === 'stt' ? `transcribed with ${sttNote}` : `STT skipped: ${sttNote}`);
  }
  // Per side: a side whose words didn't arrive live (e.g. Bolna sends audio only) gets its platform's transcript.
  {
    for (const side of ['tester', 'target'] as const) {
      if (lines.some((l) => l.side === side)) continue;
      const a = side === 'tester' ? tester : target, s = sessionRows.find((x) => x.side === side);
      const fetcher = platformAdapter(a.platform).fetchTranscript;
      if (fetcher && s?.remote_session_id) {
        const got = await logged({ connectionId: a.connection_id, platform: a.platform, op: 'fetchTranscript', runId }, () => fetcher(creds(a.credentials), s.remote_session_id!)).catch(() => null);
        // Platform times count from that session's start; the room clock starts at the run's start.
        const offset = s.started_at && t0 ? new Date(s.started_at).getTime() - t0 : 0;
        // Lines without a time (Bolna's transcript has none) are placed on this side's turns in order, below.
        for (const l of got ?? []) if (l.speaker === 'agent') lines.push({ side, text: l.text, at: l.atMs === undefined ? NaN : l.atMs + offset });
      }
    }
  }

  // Rescore of a run whose platform has no transcript to fetch: the live lines saved during the call.
  if (!lines.length) {
    const saved = await db.selectFrom('run_events').select(['side', 'at_ms', 'payload']).where('run_id', '=', runId).where('kind', '=', 'transcript_line').orderBy('at_ms').execute();
    for (const e of saved) lines.push({ side: e.side as Side, text: String((e.payload as { text?: string }).text ?? ''), at: e.at_ms });
  }

  // Turns, cases, measurements, scores.
  if (!o.rescore) await setStatus(runId, 'scoring');
  const segs = segments(speech, endAt);
  const ts = buildTurns(segs);
  for (const side of ['tester', 'target'] as const) {
    const untimed = lines.filter((l) => l.side === side && Number.isNaN(l.at)), own = ts.filter((t) => t.side === side);
    untimed.forEach((l, k) => { l.at = own[Math.min(k, own.length - 1)]?.start ?? 0; });
  }
  attachText(ts, lines);
  const markers = (await db.selectFrom('run_events').select(['kind', 'payload', 'at_ms']).where('run_id', '=', runId).where('kind', 'in', ['case_start', 'case_end']).execute())
    .map((m) => ({ kind: m.kind, key: String((m.payload as { case?: string }).case), at: m.at_ms }));
  // No markers at all (imported tester, or tools failed): let the AI find the case boundaries in the transcript.
  let guessed: Awaited<ReturnType<typeof splitCases>> = null;
  if (!markers.some((m) => m.kind === 'case_start') && ts.some((t) => t.text)) {
    const pick = await pickLlm(sheetJudge?.judge_model_id);
    if (pick) { guessed = await splitCases(buildModel(pick), cases, ts, { runId, model: `${pick.provider} · ${pick.model}` }); log(runId, guessed ? `cases split by AI (${guessed.length})` : 'AI case split unusable; splitting evenly'); }
  }
  const cs = caseSegments(cases.map((c) => c.key), markers, ts, endAt, guessed);
  const callMetrics = metrics(ts, segs, 0, endAt, silenceMs);
  const caseMetrics = Object.fromEntries(cs.map((c) => [c.key, metrics(ts, segs, c.start, c.end, silenceMs)]));
  const sides = { tester: sideReport('tester', readWav(path.join(dir, 'tester.wav')).samples, segs, ts), target: sideReport('target', readWav(path.join(dir, 'target.wav')).samples, segs, ts) };
  const reached = cases.filter((c) => cs.some((s) => s.key === c.key)), missed = cases.filter((c) => !reached.includes(c));
  if (missed.length) log(runId, `${reached.length} of ${cases.length} cases reached; not reached: ${missed.map((c) => c.key).join(', ')}`);
  const endNote = missed.length ? explainEnd(endReason, markers, ts) : null;
  if (endNote) log(runId, endNote);
  const { rows, overall, perCase } = await scoreRun({ criteria, cases: reached, missed, caseMetrics, callMetrics, turns: ts, judge });

  await db.transaction().execute(async (tx) => {
    await tx.deleteFrom('turns').where('run_id', '=', runId).execute();
    await tx.deleteFrom('case_segments').where('run_id', '=', runId).execute();
    await tx.deleteFrom('scores').where('run_id', '=', runId).execute();
    if (ts.length) await tx.insertInto('turns').values(ts.map((t) => ({ run_id: runId, n: t.n, case_key: t.caseKey, side: t.side, start_ms: Math.round(t.start), end_ms: Math.round(t.end), latency_ms: t.latency, text: t.text || '(no transcript)', words: t.text ? t.text.split(/\s+/).length : 0, source: transcriptSource as 'platform' | 'stt', flags: t.interrupted ? ['talk-over'] : [] }))).execute();
    if (cs.length) await tx.insertInto('case_segments').values(cs.map((c) => ({ run_id: runId, case_key: c.key, start_ms: Math.round(c.start), end_ms: Math.round(c.end), boundary: c.boundary }))).execute();
    if (rows.length) await tx.insertInto('scores').values(rows.map((r) => ({ run_id: runId, case_key: r.caseKey, criterion_id: null, criterion_name: r.criterion.name, value: r.value, level: r.level === null ? null : String(r.level), max_level: r.maxLevel === null ? null : String(r.maxLevel), evidence: json(r.evidence), reasoning: r.reasoning, confidence: r.confidence === null ? null : String(r.confidence), scored: r.scored }))).execute();
    // Run-level rows per criterion, which the runs list and dashboards read.
    const runLevel = criteria.filter((c) => c.scope !== 'call').map((c) => { const vs = rows.filter((r) => r.criterion.id === c.id && r.scored).map((r) => r.value!); return { c, v: vs.length ? Math.round(c.rollup === 'worst' ? Math.min(...vs) : vs.reduce((a, b) => a + b, 0) / vs.length) : null }; });
    if (runLevel.length) await tx.insertInto('scores').values(runLevel.map((x) => ({ run_id: runId, case_key: null, criterion_id: null, criterion_name: x.c.name, value: x.v, level: null, max_level: null, evidence: json([]), reasoning: 'Run-level rollup', confidence: null, scored: x.v !== null }))).execute();
    // Pass rate, from the sheet itself: case results of its Outcome-category criteria; a pass is the rubric's top level.
    const outcome = rows.filter((r) => r.caseKey && r.criterion.category === 'Outcome' && r.scored);
    await tx.updateTable('runs').set({
      // A call that failed before any case was reached tested nothing: call-level criteria (no talk-overs!) would still score it.
      status: o.status, score: ts.length && !(o.status === 'error' && !reached.length) ? overall : null, ended_at: o.rescore && run.ended_at ? new Date(run.ended_at).toISOString() : now(), error: endReason.startsWith('error') ? endReason.slice(7) : null,
      metrics: json({ p50: callMetrics.latency_p50, p90: callMetrics.latency_p90, max: callMetrics.latency_max, talkOvers: callMetrics.talk_over_count, silences: callMetrics.silences_over_3s, longestSilence: callMetrics.longest_silence, bargeInYield: callMetrics.barge_in_yield, talkRatio: callMetrics.talk_ratio, timeToFirstWord: callMetrics.time_to_first_word, turns: callMetrics.turns, minutes: Math.round((endAt / 60000) * 10) / 10, endNote, passRate: outcome.length ? Math.round((outcome.filter((r) => r.level !== null && r.level === r.maxLevel).length / outcome.length) * 100) : null, endReason, perCase, coverage: { reached: reached.length, total: cases.length, missed: missed.map((c) => c.key) }, turnTaking: turnTaking(ts), judge: judge?.id ?? null, sides, tracks, vad: vadId, ...(o.audioPath ? { audioPath: o.audioPath } : {}), transcript: transcriptSource, sttNote }),
    }).where('id', '=', runId).execute();
  });
  log(runId, `done: score ${overall ?? 'n/a'}, ${ts.length} turns, ${cs.length} case segments, p50 ${callMetrics.latency_p50} ms`);
}

/** Score a finished run again from what it stored, with the reviewer's reason passed to the judge. */
export async function rescoreRun(rescoreId: string, judgeFor: (runId: string, note: string) => Promise<Judge | null>) {
  const req = await db.selectFrom('run_rescores').selectAll().where('id', '=', rescoreId).executeTakeFirstOrThrow();
  const run = await db.selectFrom('runs').selectAll().where('id', '=', req.run_id).executeTakeFirstOrThrow();
  const m = (run.metrics ?? {}) as { endReason?: string; tracks?: Partial<Record<Side, string>>; vad?: string; minutes?: number; audioPath?: 'direct' | 'room' };
  const dir = path.join(RECORDINGS, run.id);
  await ensureLocal(run.id).catch(() => {});
  let endAt = Math.round((m.minutes ?? 0) * 60_000);
  try { endAt = Math.round((readWav(path.join(dir, 'tester.wav')).samples.length / 16000) * 1000); } catch { /* no recording: keep the stored length */ }
  if (!endAt) throw new Error('This run has no recording or length to score from.');
  log(run.id, `rescoring: ${req.reason.slice(0, 80)}`);
  // The previous judgments are replaced: their traces and undecided review items go with them.
  await db.deleteFrom('run_events').where('run_id', '=', run.id).where('kind', 'in', ['judge_call', 'model_call']).execute();
  await db.deleteFrom('reviews').where('run_id', '=', run.id).where('decision', 'is', null).execute();
  await scoreStored(run.id, await judgeFor(run.id, req.reason), { endAt, endReason: m.endReason ?? 'rescored', status: run.status, liveLines: [], tracks: m.tracks ?? {}, vadId: m.vad ?? 'silero', rescore: true, audioPath: m.audioPath });
  return (await db.selectFrom('runs').select('score').where('id', '=', run.id).executeTakeFirstOrThrow()).score;
}
