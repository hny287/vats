import { mkdirSync } from 'node:fs';
import path from 'node:path';
import { sql } from 'kysely';
import { db } from '@/lib/server/db';
import { unseal } from '@/lib/server/vault';
import { WavWriter, readWav, stereo, writeWav } from '@/lib/engine/audio';
import { platformAdapter } from '@/lib/adapters/platform';
import { logged } from '@/lib/server/api-log';
import { bridge, createRoom, deleteRoom, observe } from './room';
import { RECORDINGS } from './execute';

/**
 * Talk: a person talks to one agent from the browser (agent page → Talk).
 * The agent joins its own LiveKit room as "target"; the browser joins as "tester" (mic in, agent's voice out), so the
 * same bridge as a run carries the audio. Both sides are recorded; the transcript is saved as it comes.
 * Ends on Stop, when the agent hangs up, or after MAX_MINUTES.
 */
const MAX_MINUTES = 10;
const creds = (sealed: unknown): Record<string, string> => Object.fromEntries(Object.entries((sealed ?? {}) as Record<string, string>).map(([k, v]) => [k, unseal(v) ?? '']));

export async function runTalk(id: string) {
  const t = await db.selectFrom('talk_sessions').innerJoin('agents as a', 'a.id', 'talk_sessions.agent_id').leftJoin('platform_connections as c', 'c.id', 'a.connection_id')
    .select(['a.platform', 'a.remote_id', 'a.config', 'a.connection_id', 'a.role', 'c.credentials']).where('talk_sessions.id', '=', id).executeTakeFirstOrThrow();
  const room = `talk-${id}`;
  const t0 = Date.now();
  await db.updateTable('talk_sessions').set({ status: 'connecting', room, started_at: new Date(t0).toISOString() }).where('id', '=', id).execute();
  await createRoom(room, MAX_MINUTES);

  const dir = path.join(RECORDINGS, `talk-${id}`);
  mkdirSync(dir, { recursive: true });
  const recs = { tester: new WavWriter(path.join(dir, 'you.wav')), target: new WavWriter(path.join(dir, 'agent.wav')) };
  const observer = await observe(room, t0, (side, frame, atMs) => recs[side].push(frame, Math.max(0, Math.round((atMs / 1000) * 16000))));

  // Each transcript line as it comes: the agent's own words, and what the platform heard from you.
  const say = (who: 'agent' | 'you', text: string) => {
    void db.updateTable('talk_sessions').set({ transcript: sql`transcript || ${JSON.stringify([{ who, text, at: Date.now() - t0 }])}::jsonb` }).where('id', '=', id).execute().catch(() => {});
  };

  let endReason = 'ended', session: Awaited<ReturnType<ReturnType<typeof platformAdapter>['openSession']>> | null = null, br: { close(): Promise<void> } | null = null;
  try {
    const adapter = platformAdapter(t.platform);
    session = await logged({ connectionId: t.connection_id, platform: t.platform, op: 'openSession:talk', runId: undefined }, () =>
      adapter.openSession(creds(t.credentials), { runId: id, role: t.role === 'tester' ? 'tester' : 'target', agent: { remoteId: t.remote_id, config: (t.config ?? {}) as Record<string, unknown> } }));
    session.onTranscript((l) => say(l.speaker === 'agent' ? 'agent' : 'you', l.text));
    br = await bridge(room, 'target', session);
    await db.updateTable('talk_sessions').set({ status: 'live', remote_session_id: session.remoteSessionId ?? null }).where('id', '=', id).execute();
    console.log(`[talk ${id.slice(0, 8)}] live: ${t.platform}`);
    endReason = await new Promise<string>((resolve) => {
      let done = false;
      const finish = (why: string) => { if (done) return; done = true; clearTimeout(limit); clearInterval(poll); resolve(why); };
      const limit = setTimeout(() => finish(`time limit (${MAX_MINUTES} min)`), MAX_MINUTES * 60_000);
      const poll = setInterval(async () => {
        const r = await db.selectFrom('talk_sessions').select('stop_requested_at').where('id', '=', id).executeTakeFirst().catch(() => null);
        if (r?.stop_requested_at) finish('stopped');
      }, 1000);
      void session!.ended.then((r) => finish(`agent: ${r.reason}`));
    });
  } catch (e) {
    endReason = `error: ${(e as Error).message}`;
  } finally {
    await session?.close().catch(() => {});
    await br?.close().catch(() => {});
    await observer.close().catch(() => {});
    await deleteRoom(room);
    for (const r of Object.values(recs)) r.close();
    try { writeWav(path.join(dir, 'call.wav'), stereo(readWav(path.join(dir, 'you.wav')).samples, readWav(path.join(dir, 'agent.wav')).samples), 16000, 2); } catch { /* one side never spoke */ }
  }
  const failed = endReason.startsWith('error');
  await db.updateTable('talk_sessions').set({ status: failed ? 'error' : 'ended', end_reason: endReason, error: failed ? endReason.slice(7, 500) : null, ended_at: new Date().toISOString() }).where('id', '=', id).execute();
  console.log(`[talk ${id.slice(0, 8)}] ${endReason}`);

  // The platform's own price for the session, when it reports one (it settles shortly after the call ends).
  const adapter = platformAdapter(t.platform);
  if (!failed && adapter.callCost && session?.remoteSessionId) {
    for (let k = 0; k < 6; k++) {
      const usd = await adapter.callCost(creds(t.credentials), session.remoteSessionId).catch(() => null);
      if (usd !== null) { await db.updateTable('talk_sessions').set({ cost: String(usd) }).where('id', '=', id).execute(); break; }
      await new Promise((r) => setTimeout(r, 10_000));
    }
  }
}
