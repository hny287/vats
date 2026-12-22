import { displayTz } from '@/lib/server/settings';
import 'server-only';
import { sql } from 'kysely';
import { db } from '@/lib/server/db';
import { averageScore } from '@/lib/call-plan';
import type { Agent, Case, Connection, Criterion, ModelConfig, PlatformId, Sheet, Suite } from '@/lib/mock';
import type { HistRun } from '@/lib/data';
import type { Adapter, KindId } from '@/lib/registry';

export function ago(d: Date | string | null | undefined): string {
  if (!d) return 'never';
  const t = new Date(d).getTime(), s = Math.max(0, (Date.now() - t) / 1000);
  if (s < 60) return 'just now';
  if (s < 3600) return `${Math.floor(s / 60)} min ago`;
  if (s < 86400) return `${Math.floor(s / 3600)} h ago`;
  if (s < 172800) return 'yesterday';
  if (s < 604800) return `${Math.floor(s / 86400)} days ago`;
  return new Date(t).toLocaleDateString('en-US', { timeZone: displayTz(), month: 'short', day: 'numeric' });
}
// In the workspace time zone (Settings → General).
const stamp = (d: Date | string) => new Date(d).toLocaleString('en-US', { timeZone: displayTz(), month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
const obj = (v: unknown) => (v && typeof v === 'object' ? (v as Record<string, unknown>) : {});

export async function listConnections(): Promise<Connection[]> {
  const rows = await db.selectFrom('platform_connections as c')
    .select(['c.id', 'c.platform', 'c.name', 'c.status', 'c.last_error', 'c.tested_at'])
    .select((e) => e.selectFrom('agents').whereRef('agents.connection_id', '=', 'c.id').select(sql<number>`count(*)::int`.as('n')).as('agents'))
    .orderBy('c.created_at').execute();
  return rows.map((r) => ({ id: r.id, platform: r.platform as PlatformId, name: r.name, status: r.status as Connection['status'], agents: r.agents ?? 0, tested: ago(r.tested_at), error: r.last_error ?? undefined }));
}

/**
 * A voice or model setting as text for the UI. Testers made in VATS store a label ("Vapi · Elliot"); agents imported
 * from a platform keep its own setting object ({ provider, voiceId } or { provider, model, … }), which React can't
 * render (it crashed the Agents page with an imported tester).
 */
export function settingLabel(v: unknown): string | undefined {
  if (typeof v === 'string') return v;
  if (!v || typeof v !== 'object') return undefined;
  const o = v as Record<string, unknown>, name = [o.name, o.voiceId, o.model, o.voice].find((x) => typeof x === 'string' && x);
  return [typeof o.provider === 'string' ? o.provider : '', name as string | undefined].filter(Boolean).join(' · ') || undefined;
}

export async function listAgents(): Promise<Agent[]> {
  const rows = await db.selectFrom('agents').selectAll()
    .select((e) => e.selectFrom('runs').whereRef('runs.target_id', '=', 'agents.id').where('runs.score', 'is not', null).where(sql<boolean>`runs.snapshot->>'split' is null`).orderBy('runs.created_at', 'desc').limit(1).select('runs.score').as('last_score'))
    .orderBy('role', 'desc').orderBy('created_at').execute();
  return rows.map((r) => {
    const c = obj(r.config);
    return {
      id: r.id, name: r.name, role: r.role as Agent['role'], platform: r.platform as PlatformId, connection: r.connection_id ?? '', remoteId: r.remote_id,
      voice: settingLabel(c.voice), voiceRef: c.voiceRef as { provider: string; voiceId: string; model?: string; name?: string } | undefined, modelRef: c.modelRef as { provider: string; model: string } | undefined, model: settingLabel(c.model), persona: c.persona as string | undefined, tonality: c.tonality as string | undefined, behaviour: c.behaviour as string | undefined,
      fetched: ago(r.fetched_at), reachable: r.reachable, lastScore: r.last_score ?? undefined,
    };
  });
}
export const getAgent = async (id: string) => (await listAgents()).find((a) => a.id === id) ?? null;
export async function getAgentConfig(id: string) {
  const r = await db.selectFrom('agents').select(['config', 'version']).where('id', '=', id).executeTakeFirst();
  return r ? { config: obj(r.config), version: r.version } : null;
}

export async function listSuites(): Promise<Suite[]> {
  const [suites, cases] = await Promise.all([
    db.selectFrom('suites').selectAll().orderBy('created_at').execute(),
    db.selectFrom('cases').selectAll().orderBy('suite_id').orderBy('position').execute(),
  ]);
  return suites.map((s) => {
    const cs: Case[] = cases.filter((c) => c.suite_id === s.id).map((c) => ({ id: c.key, title: c.title, intent: c.intent, expected: c.expected, details: c.details, category: c.category, tags: c.tags }));
    return { id: s.id, name: s.name, description: s.description, minutes: Math.max(1, Math.round(cs.length * 1.5)), updated: ago(s.updated_at), cases: cs };
  });
}
export const getSuite = async (id: string) => (await listSuites()).find((s) => s.id === id) ?? null;

export async function listSheets(): Promise<Sheet[]> {
  const [sheets, crit] = await Promise.all([
    db.selectFrom('scoring_sheets').selectAll().orderBy('created_at').execute(),
    db.selectFrom('criteria').selectAll().orderBy('sheet_id').orderBy('position').execute(),
  ]);
  return sheets.map((h) => ({
    id: h.id, name: h.name, updated: ago(h.updated_at), transcript: h.transcript as Sheet['transcript'], judge: h.judge_model_id ?? '', stt: h.stt_model_id ?? undefined,
    criteria: crit.filter((c) => c.sheet_id === h.id).map((c): Criterion => {
      const rub = obj(c.rubric);
      return { id: c.id, name: c.name, category: c.category, scope: c.scope as Criterion['scope'], kind: c.kind as Criterion['kind'], weight: c.weight, rollup: (c.rollup ?? undefined) as Criterion['rollup'], metric: c.metric ?? undefined, bands: rub.bands as Criterion['bands'], levels: rub.levels as Criterion['levels'] };
    }),
  }));
}
export const getSheet = async (id: string) => (await listSheets()).find((s) => s.id === id) ?? null;

export async function listModels(): Promise<ModelConfig[]> {
  const rows = await db.selectFrom('model_configs').selectAll().orderBy('kind').orderBy('priority', 'desc').execute();
  return rows.map((m) => ({ id: m.id, kind: m.kind as ModelConfig['kind'], name: m.name, provider: m.provider, model: m.model, priority: m.priority, enabled: m.enabled, status: m.status as ModelConfig['status'], ms: (obj(m.params).ms as number | undefined) }));
}

export async function listComponents(): Promise<Adapter[]> {
  const [rows, agentsBy, conns, models, sheets, runs] = await Promise.all([
    db.selectFrom('components').selectAll().where('kind', 'not in', ['llm', 'stt']).orderBy('created_at').execute(),
    db.selectFrom('agents').select(['platform', (e) => e.fn.countAll<number>().as('n')]).groupBy('platform').execute(),
    db.selectFrom('platform_connections').select(['platform', 'status']).execute(),
    db.selectFrom('model_configs').selectAll().orderBy('priority', 'desc').orderBy('created_at', 'desc').execute(),
    db.selectFrom('scoring_sheets').select(['judge_model_id', 'stt_model_id', 'transcript']).execute(),
    db.selectFrom('runs').select((e) => e.fn.countAll<number>().as('n')).executeTakeFirst(),
  ]);
  // Judge calls that worked in real runs count as proof the model works, tested or not.
  const judged = await sql<{ model: string; ok: number }>`select payload->>'model' as model, count(*) filter (where not (payload ? 'error'))::int as ok from run_events where kind = 'judge_call' group by 1`.execute(db);
  const okCalls = (m: { provider: string; model: string }) => judged.rows.find((r) => r.model === `${m.provider} · ${m.model}`)?.ok ?? 0;
  const plat = (p: string) => (p === 'livekit-agents' ? 'livekit' : p === 'custom-ws' ? 'custom' : p);
  const agentsOf = (p: string) => Number(agentsBy.find((x) => x.platform === plat(p))?.n ?? 0);
  const connsOf = (p: string) => conns.filter((c) => c.platform === plat(p));
  // Platforms: status from the real connections.
  const platformStatus = (p: string): Adapter['status'] => { const cs = connsOf(p); return cs.some((c) => c.status === 'ok') ? 'active' : cs.some((c) => c.status === 'error') ? 'failing' : cs.length ? 'available' : 'not configured'; };
  const [hookCount, notifyRow, storageRow] = await Promise.all([
    db.selectFrom('webhooks').select((e) => e.fn.countAll<number>().as('n')).executeTakeFirst(),
    db.selectFrom('settings').select('value').where('key', '=', 'notify').executeTakeFirst(),
    db.selectFrom('settings').select('value').where('key', '=', 'storage').executeTakeFirst(),
  ]);
  const nv = (notifyRow?.value ?? {}) as { slack?: { url?: string }; email?: { host?: string; to?: string } };
  const s3v = ((storageRow?.value ?? {}) as { s3?: { endpoint?: string; bucket?: string; accessKeyId?: string; secretAccessKey?: string } }).s3;
  const { PLATFORM_ADAPTERS } = await import('@/lib/adapters/platform');
  const real = (kind: string, adapter: string, status: Adapter['status']): Adapter['status'] => {
    if (kind === 'notify') return (adapter === 'webhook' ? Number(hookCount?.n ?? 0) > 0 : adapter === 'slack' ? !!nv.slack?.url : !!(nv.email?.host && nv.email?.to)) ? 'active' : 'not configured';
    if (kind === 'storage' && adapter === 's3') return s3v?.endpoint && s3v.bucket && s3v.accessKeyId && s3v.secretAccessKey ? status === 'active' ? 'active' : 'available' : 'not configured';
    return status;
  };
  const out: Adapter[] = rows.map((a) => ({
    id: a.id, kind: a.kind as KindId, name: a.name, version: a.version, source: a.source as Adapter['source'],
    status: a.kind === 'platform' ? platformStatus(a.adapter) : real(a.kind, a.adapter, a.status as Adapter['status']),
    note: a.kind === 'platform' && !PLATFORM_ADAPTERS[plat(a.adapter)] ? 'Not built: Twilio has no way to reach an agent from a server without a phone call or a browser.' : undefined,
    usedBy: a.kind === 'platform' ? `${agentsOf(a.adapter)} agents · ${connsOf(a.adapter).length} connections` : a.is_default && ['room', 'vad', 'storage'].includes(a.kind) ? `all runs (${Number(runs?.n ?? 0)})` : a.is_default ? 'default' : '—',
    isDefault: a.kind === 'notify' ? false : a.is_default,
  }));
  // LLM and STT: the real configs on Scorer models. The default is the one used when a sheet names none (or its own cannot run).
  const usable = (m: (typeof models)[number]) => m.enabled && Object.keys((m.credentials ?? {}) as object).length > 0;
  for (const kind of ['llm', 'stt'] as const) {
    const mine = models.filter((m) => m.kind === kind);
    const fallback = mine.find(usable);
    for (const m of mine) {
      const n = sheets.filter((sh) => (kind === 'llm' ? sh.judge_model_id === m.id : sh.transcript === 'stt' && sh.stt_model_id === m.id)).length;
      out.push({
        id: `model:${m.id}`, kind, name: m.name, version: m.model, source: m.location === 'local' ? 'local container' : 'cloud',
        status: !usable(m) ? 'not configured' : m.status === 'error' ? 'failing' : m.status === 'ok' || okCalls(m) > 0 ? 'active' : 'available',
        usedBy: `${n} sheet${n === 1 ? '' : 's'}${m === fallback ? (kind === 'llm' ? ' · fallback judge' : ' · fallback STT') : ''}`,
        isDefault: m === fallback,
        note: !m.enabled ? 'Turned off on Scorer models.' : !usable(m) ? 'No key yet.' : m.status === 'error' ? 'Last test failed. Press Test for details.' : okCalls(m) > 0 ? `${okCalls(m)} successful judge call${okCalls(m) === 1 ? '' : 's'} in runs.` : m.status === 'ok' ? undefined : 'Not tested yet.',
      });
    }
  }
  return out;
}

export async function listRuns(opts: { limit?: number } = {}): Promise<HistRun[]> {
  let q = db.selectFrom('runs').selectAll().orderBy('created_at', 'desc');
  if (opts.limit) q = q.limit(opts.limit);
  const runs = await q.execute();
  if (!runs.length) return [];
  const scores = await db.selectFrom('scores').select(['run_id', 'criterion_name', 'value']).where('scored', '=', true).where('case_key', 'is', null).where('run_id', 'in', runs.map((r) => r.id)).execute();
  return runs.map((r) => {
    const m = obj(r.metrics);
    const minutes = Number(m.minutes ?? (r.started_at && r.ended_at ? (new Date(r.ended_at).getTime() - new Date(r.started_at).getTime()) / 60000 : 0));
    return {
      id: r.id, tester: r.tester_id, target: r.target_id, suite: r.suite_id, sheet: r.sheet_id, status: r.status as HistRun['status'],
      started: r.started_at ? stamp(r.started_at) : `queued ${ago(r.created_at)}`, duration: `${String(Math.floor(minutes)).padStart(2, '0')}:${String(Math.round((minutes % 1) * 60)).padStart(2, '0')}`,
      score: r.score ?? undefined, error: r.error ?? undefined, ts: new Date(r.created_at).getTime(), version: r.target_version ?? '—',
      p50: Number(m.p50 ?? 0), p90: Number(m.p90 ?? 0), talkOvers: Number(m.talkOvers ?? 0), silences: Number(m.silences ?? 0), cost: Number(r.cost), minutes: Math.round(minutes * 10) / 10,
      crit: scores.filter((s) => s.run_id === r.id && s.value !== null).map((s) => s.value as number), passRate: Number(m.passRate ?? 0),
      critByName: Object.fromEntries(scores.filter((s) => s.run_id === r.id && s.value !== null).map((s) => [s.criterion_name, s.value as number])),
      talkRatio: typeof m.talkRatio === 'number' ? m.talkRatio : undefined, sides: (m.sides as Record<string, Record<string, number | null>> | undefined) ?? undefined,
      coverage: (m.coverage as { reached: number; total: number } | undefined) ?? undefined, endReason: typeof m.endReason === 'string' ? m.endReason : undefined,
      caseNow: m.caseNow as number | undefined, batchId: r.batch_id ?? undefined, phoneLine: (r.snapshot as { phoneLine?: boolean }).phoneLine === true || undefined, waiting: r.status === 'queued' && typeof m.waiting === 'string' ? m.waiting : undefined, onlyCase: (() => { const s = r.snapshot as { split?: boolean; cases?: { key: string; title: string }[] }; return s.split && s.cases?.[0] ? { key: s.cases[0].key, title: s.cases[0].title } : undefined; })(), perCase: (m.perCase as Record<string, number | null> | undefined) ?? undefined,
    };
  });
}
export async function getRun(id: string) {
  const r = await db.selectFrom('runs').select('id').where('id', '=', id).executeTakeFirst();
  if (!r) return null;
  return (await listRuns()).find((x) => x.id === id) ?? null;
}

export async function listAlerts() {
  const rows = await db.selectFrom('alerts').selectAll().orderBy('created_at', 'desc').execute();
  return rows.map((a) => ({ id: a.id, severity: a.severity as 'high' | 'medium' | 'low', target: a.target_id, title: a.title, detail: a.detail, metric: a.metric, before: a.before, after: a.after, since: a.since, run: a.run_id ?? '', ts: new Date(a.created_at).getTime(), state: a.state as 'open' | 'acknowledged' | 'resolved' , occurrences: a.occurrences, lastSeen: a.last_seen_at ? new Date(a.last_seen_at).getTime() : undefined, resolvedNote: a.resolved_note, rule: a.rule_id }));
}
export async function listAlertRules() {
  return db.selectFrom('alert_rules').selectAll().orderBy('created_at').execute();
}

export async function listReviews() {
  const rows = await db.selectFrom('reviews').selectAll().where('decision', 'is', null).execute();
  return rows.map((r) => ({ id: r.id, run: r.run_id, case: r.case_key ?? '', criterion: r.criterion_name, level: r.level, confidence: Number(r.confidence), why: r.why }));
}

export async function listBatches() {
  const [batches, runs] = await Promise.all([db.selectFrom('batches').selectAll().orderBy('created_at', 'desc').execute(), db.selectFrom('runs').select(['batch_id', 'target_id', 'score', 'status', sql<boolean>`snapshot->>'split' is not null`.as('split')]).where('batch_id', 'is not', null).orderBy('created_at', 'desc').execute()]);
  return batches.map((b) => {
    const rs = runs.filter((r) => r.batch_id === b.id);
    const targets = [...new Set(rs.map((r) => r.target_id))], perCase = rs.some((r) => r.split);
    const done = rs.filter((r) => ['done', 'stopped', 'error'].includes(r.status)).length;
    return { id: b.id, name: b.name, tester: b.tester_id, suite: b.suite_id, sheet: b.sheet_id, status: (rs.length && done === rs.length ? 'done' : b.status) as 'running' | 'done', created: ago(b.created_at), perCase, concurrency: b.concurrency, done, total: rs.length, targets, scores: Object.fromEntries(targets.map((t) => [t, perCase ? averageScore(rs.filter((r) => r.target_id === t)) : rs.find((r) => r.target_id === t && r.score !== null)?.score ?? null])) };
  });
}

export async function getSettings() {
  const rows = await db.selectFrom('settings').selectAll().execute();
  const keys = (await db.selectFrom('apikey').select(['id', 'name', 'start', 'permissions', 'createdAt', 'lastRequest', 'expiresAt', 'rateLimitEnabled', 'rateLimitMax']).orderBy('createdAt', 'desc').execute()).map((k) => ({ id: k.id, name: k.name ?? '', prefix: k.start ?? 'vats_live_', permissions: (() => { try { return JSON.parse(k.permissions ?? '{}') as Record<string, string[]>; } catch { return {}; } })(), created_at: k.createdAt, last_used_at: k.lastRequest, expiresAt: k.expiresAt ? new Date(k.expiresAt).toISOString() : null, perHour: k.rateLimitEnabled ? k.rateLimitMax : null }));
  const hooks = await db.selectFrom('webhooks').selectAll().execute();
  return {
    values: Object.fromEntries(rows.filter((r) => r.key !== 'notify' && r.key !== 'storage').map((r) => [r.key, obj(r.value)])) as Record<string, Record<string, unknown>>,
    keys: keys.map((k) => ({ id: k.id, name: k.name, prefix: k.prefix, permissions: k.permissions, created: ago(k.created_at), lastUsed: ago(k.last_used_at), expiresAt: k.expiresAt, perHour: k.perHour })),
    hooks: hooks.map((w) => ({ id: w.id, url: w.url, events: w.events, status: w.status, last: obj(w.last_delivery).at ? String(obj(w.last_delivery).at) : '—' })),
    storage: (() => { const st = (obj(rows.find((r) => r.key === 'storage')?.value) as { s3?: Record<string, string> }).s3 ?? {}; return { endpoint: st.endpoint ?? '', region: st.region ?? 'us-east-1', bucket: st.bucket ?? '', accessKeyId: st.accessKeyId ?? '', prefix: st.prefix ?? 'vats', secretSet: !!st.secretAccessKey }; })(),
    // Notify settings without secrets: only whether one is stored.
    notify: (() => { const n = obj(rows.find((r) => r.key === 'notify')?.value) as { slack?: { url?: string; events?: string[] }; email?: { host?: string; port?: number; user?: string; pass?: string; from?: string; to?: string; events?: string[] } };
      return { slack: { set: !!n.slack?.url, events: n.slack?.events ?? [] }, email: { host: n.email?.host ?? '', port: n.email?.port ?? 587, user: n.email?.user ?? '', passSet: !!n.email?.pass, from: n.email?.from ?? '', to: n.email?.to ?? '', events: n.email?.events ?? [] } }; })(),
  };
}

export async function getRunDetail(id: string) {
  const { existsSync } = await import('node:fs');
  const path = await import('node:path');
  const [run, turns, segs, scores, sessions, judge] = await Promise.all([
    db.selectFrom('runs').select(['metrics', 'snapshot']).where('id', '=', id).executeTakeFirstOrThrow(),
    db.selectFrom('turns').selectAll().where('run_id', '=', id).orderBy('n').execute(),
    db.selectFrom('case_segments').selectAll().where('run_id', '=', id).orderBy('start_ms').execute(),
    db.selectFrom('scores').selectAll().where('run_id', '=', id).orderBy('id').execute(),
    db.selectFrom('run_sessions').selectAll().where('run_id', '=', id).orderBy('side', 'desc').execute(),
    db.selectFrom('run_events').select(['payload']).where('run_id', '=', id).where('kind', '=', 'judge_call').orderBy('id').execute(),
  ]);
  const snap = obj(run.snapshot) as { cases?: { key: string; title: string; intent: string; expected: string }[]; criteria?: { name: string; weight: number; kind: string; scope: string; metric?: string | null; rubric?: { bands?: { below: number | null; level: number }[]; levels?: { level: number; label: string }[] } }[] };
  const dir = path.join(process.cwd(), 'data', 'recordings', id);
  const n = (v: unknown) => (v === null || v === undefined ? null : Number(v));
  return {
    metrics: obj(run.metrics),
    turns: turns.map((t) => ({ n: t.n, side: t.side as 'tester' | 'target', caseKey: t.case_key, start: t.start_ms, end: t.end_ms, latency: t.latency_ms, text: t.text, words: t.words, flags: t.flags })),
    segments: segs.map((s) => ({ key: s.case_key, start: s.start_ms, end: s.end_ms, boundary: s.boundary as 'marker' | 'inferred' })),
    cases: (snap.cases ?? []).map((c) => ({ key: c.key, title: c.title, intent: c.intent, expected: c.expected })),
    // The rubric frozen with the run, so the report explains each score with the sheet's own levels and bands.
    criteria: (snap.criteria ?? []).map((c) => ({ name: c.name, weight: c.weight, kind: c.kind, scope: c.scope, metric: c.metric ?? null, rubric: c.rubric ?? {} })),
    scores: scores.filter((s) => !(s.case_key === null && s.reasoning === 'Run-level rollup' && scores.some((o) => o.case_key === null && o.criterion_name === s.criterion_name && o.id !== s.id && o.reasoning !== 'Run-level rollup')))
      .map((s) => ({ caseKey: s.case_key, criterion: s.criterion_name, value: s.value, level: n(s.level), maxLevel: n(s.max_level), evidence: (Array.isArray(s.evidence) ? s.evidence : []) as string[], reasoning: s.reasoning, confidence: n(s.confidence), scored: s.scored })),
    hasCall: existsSync(path.join(dir, 'call.wav')) || !!obj(run.metrics).s3,
    sessions: sessions.map((s) => ({ side: s.side, platform: s.platform, transport: s.transport, joined: s.joined, trackSid: s.track_sid, endReason: s.end_reason, hasRecording: existsSync(path.join(dir, `${s.side}.wav`)) || !!obj(run.metrics).s3 })),
    judgeCalls: judge.map((j) => { const p = obj(j.payload); return { criterion: String(p.criterion ?? ''), caseKey: (p.case as string | null) ?? null, ms: Number(p.ms ?? 0), model: String(p.model ?? ''), level: p.level as number | undefined, confidence: p.confidence as number | undefined, inputTokens: p.inputTokens as number | null, outputTokens: p.outputTokens as number | null, error: p.error as string | undefined }; }),
  };
}

export async function listJudgeCalls(limit = 200) {
  const rows = await db.selectFrom('run_events').innerJoin('runs', 'runs.id', 'run_events.run_id').select(['run_events.id', 'run_events.run_id', 'run_events.payload', 'runs.created_at']).where('run_events.kind', 'in', ['judge_call', 'model_call']).orderBy('run_events.id', 'desc').limit(limit).execute();
  return rows.map((r) => {
    const p = obj(r.payload);
    return { id: String(r.id), run: r.run_id, ts: new Date(r.created_at).getTime(), criterion: String(p.criterion ?? ''), caseKey: (p.case as string | null) ?? null, model: String(p.model ?? ''), ms: Number(p.ms ?? 0), level: p.level as number | undefined, confidence: p.confidence as number | undefined, inputTokens: (p.inputTokens as number | null) ?? null, outputTokens: (p.outputTokens as number | null) ?? null, error: p.error as string | undefined, prompt: p.prompt as string | undefined, output: p.output as unknown };
  });
}

export async function listVersions() {
  const rows = await db.selectFrom('agent_versions').select(['agent_id', 'version', 'note', 'diff', 'detected_at']).orderBy('detected_at').execute();
  return rows.map((v) => ({ target: v.agent_id, v: v.version, ts: new Date(v.detected_at).getTime(), note: v.note, diff: (Array.isArray(v.diff) ? v.diff : []) as string[] }));
}

export async function listNotifications() {
  const [runs, alerts, conns] = await Promise.all([
    db.selectFrom('runs').innerJoin('agents as g', 'g.id', 'runs.target_id').select(['runs.id', 'runs.status', 'runs.score', 'runs.ended_at', 'runs.error', 'g.name']).where('runs.status', 'in', ['done', 'error', 'stopped']).where('runs.ended_at', 'is not', null).orderBy('runs.ended_at', 'desc').limit(8).execute(),
    db.selectFrom('alerts').innerJoin('agents as g', 'g.id', 'alerts.target_id').select(['alerts.id', 'alerts.title', 'alerts.metric', 'alerts.before', 'alerts.after', 'alerts.created_at', 'g.name']).where('alerts.state', '=', 'open').orderBy('alerts.created_at', 'desc').limit(5).execute(),
    db.selectFrom('platform_connections').select(['id', 'name', 'last_error', 'tested_at']).where('status', '=', 'error').execute(),
  ]);
  return [
    ...runs.map((r) => ({ id: `run-${r.id}`, title: r.status === 'done' ? `Run finished · ${r.score ?? 'not scored'}` : r.status === 'error' ? 'Run failed' : 'Run stopped', detail: `${r.name}${r.error ? ` · ${r.error.slice(0, 80)}` : ''}`, href: `/runs/${r.id}`, at: new Date(r.ended_at!).getTime() })),
    ...alerts.map((a) => ({ id: `alert-${a.id}`, title: `Regression: ${a.title}`, detail: `${a.name} · ${a.metric} ${a.before} → ${a.after}`, href: '/alerts', at: new Date(a.created_at).getTime() })),
    ...conns.map((c) => ({ id: `conn-${c.id}`, title: `${c.name} is failing`, detail: c.last_error ?? 'Connection test failed', href: '/platforms', at: c.tested_at ? new Date(c.tested_at).getTime() : 0 })),
  ].sort((a, b) => b.at - a.at).slice(0, 12);
}

/** Per-connection health from the API call log. */
export async function apiStats() {
  const since = new Date(Date.now() - 24 * 3600_000).toISOString();
  const rows = await db.selectFrom('api_calls').select(['connection_id', 'op', 'ok', 'status', 'ms', 'error', 'at']).where('at', '>=', since as never).orderBy('at', 'desc').limit(5000).execute();
  const out: Record<string, { calls: number; errors: number; p50: number | null; p95: number | null; sessionStart: number | null; hourly: { h: string; calls: number; errors: number; p50: number | null; p95: number | null }[]; recent: { at: string; op: string; status: number | null; error: string }[] }> = {};
  const pct = (xs: number[], p: number) => (xs.length ? [...xs].sort((a, b) => a - b)[Math.min(xs.length - 1, Math.floor((p / 100) * xs.length))] : null);
  for (const id of [...new Set(rows.map((r) => r.connection_id).filter(Boolean))] as string[]) {
    const rs = rows.filter((r) => r.connection_id === id);
    const opens = rs.filter((r) => r.op.startsWith('openSession') && r.ok).map((r) => r.ms);
    const hourly = Array.from({ length: 24 }, (_, i) => {
      const from = Date.now() - (24 - i) * 3600_000, to = from + 3600_000;
      const hr = rs.filter((r) => { const t = new Date(r.at).getTime(); return t >= from && t < to; });
      const d = new Date(from);
      return { h: `${String(d.getUTCHours()).padStart(2, '0')}:00`, calls: hr.length, errors: hr.filter((r) => !r.ok).length, p50: pct(hr.map((r) => r.ms), 50), p95: pct(hr.map((r) => r.ms), 95) };
    });
    out[id] = { calls: rs.length, errors: rs.filter((r) => !r.ok).length, p50: pct(rs.map((r) => r.ms), 50), p95: pct(rs.map((r) => r.ms), 95), sessionStart: pct(opens, 50), hourly, recent: rs.filter((r) => !r.ok).slice(0, 8).map((r) => ({ at: new Date(r.at).toISOString(), op: r.op, status: r.status, error: r.error ?? '' })) };
  }
  return out;
}

/** Judge usage per model label, from the judge-call log. */
export async function judgeStats() {
  const since = new Date(Date.now() - 7 * 86_400_000);
  const rows = await db.selectFrom('run_events').innerJoin('runs', 'runs.id', 'run_events.run_id').select(['run_events.payload', 'runs.created_at']).where('run_events.kind', '=', 'judge_call').where('runs.created_at', '>=', since.toISOString() as never).execute();
  const out: Record<string, { calls: number; errors: number; inTok: number; outTok: number; ms: number[]; byDay: Record<string, number> }> = {};
  for (const r of rows) {
    const p = obj(r.payload), k = String(p.model ?? '');
    const s = (out[k] ??= { calls: 0, errors: 0, inTok: 0, outTok: 0, ms: [], byDay: {} });
    s.calls++; if (p.error) s.errors++;
    s.inTok += Number(p.inputTokens ?? 0); s.outTok += Number(p.outputTokens ?? 0); s.ms.push(Number(p.ms ?? 0));
    const day = new Date(r.created_at).toISOString().slice(0, 10);
    s.byDay[day] = (s.byDay[day] ?? 0) + Number(p.inputTokens ?? 0) + Number(p.outputTokens ?? 0);
  }
  return out;
}

export async function reviewAgreement() {
  const rows = await db.selectFrom('reviews').select(['criterion_name', 'decision']).where('decision', 'is not', null).execute();
  const by = [...new Set(rows.map((r) => r.criterion_name))].map((c) => { const rs = rows.filter((r) => r.criterion_name === c); return { criterion: c, decided: rs.length, agree: Math.round((rs.filter((r) => r.decision === 'confirmed').length / rs.length) * 100) }; });
  return { decided: rows.length, agree: rows.length ? Math.round((rows.filter((r) => r.decision === 'confirmed').length / rows.length) * 100) : null, by };
}

export async function confidenceHistogram() {
  const rows = await db.selectFrom('scores').select('confidence').where('scored', '=', true).where('confidence', 'is not', null).where('case_key', 'is not', null).execute();
  const vals = rows.map((r) => Number(r.confidence)).filter((v) => v < 1 || v === 1);
  const edges = [0.5, 0.6, 0.7, 0.8, 0.9, 1.01];
  return edges.map((e, i) => ({ bucket: i === 0 ? '< 0.5' : `${edges[i - 1].toFixed(1)}–${Math.min(1, e).toFixed(1)}`, count: vals.filter((v) => v < e && (i === 0 || v >= edges[i - 1])).length }));
}

/** Per-run coverage for tester stats: markers sent and cases reached. */
export async function runCoverage() {
  const [ev, seg] = await Promise.all([
    db.selectFrom('run_events').select(['run_id', (e) => e.fn.countAll<number>().as('n')]).where('kind', 'in', ['case_start', 'case_end']).groupBy('run_id').execute(),
    db.selectFrom('case_segments').select(['run_id', 'boundary', (e) => e.fn.countAll<number>().as('n')]).groupBy(['run_id', 'boundary']).execute(),
  ]);
  const out: Record<string, { markers: number; segments: number; inferred: number }> = {};
  for (const e of ev) (out[e.run_id] ??= { markers: 0, segments: 0, inferred: 0 }).markers = Number(e.n);
  for (const s of seg) { const o = (out[s.run_id] ??= { markers: 0, segments: 0, inferred: 0 }); o.segments += Number(s.n); if (s.boundary === 'inferred') o.inferred += Number(s.n); }
  return out;
}

export async function listRescores(runId: string) {
  const rows = await db.selectFrom('run_rescores').leftJoin('users as u', 'u.id', 'run_rescores.requested_by')
    .select(['run_rescores.id', 'reason', 'status', 'prev_score', 'new_score', 'error', 'run_rescores.created_at', 'finished_at', 'u.name as by'])
    .where('run_id', '=', runId).orderBy('run_rescores.created_at', 'desc').execute();
  return rows.map((r) => ({ id: r.id, reason: r.reason, status: r.status, prev: r.prev_score, next: r.new_score, error: r.error, at: new Date(r.created_at).toISOString(), by: r.by ?? 'someone' }));
}

export async function listUsers() {
  const rows = await db.selectFrom('users').select(['id', 'email', 'name', 'role', 'disabled', 'last_login_at', 'created_at', 'two_factor_enabled']).orderBy('created_at').execute();
  return rows.map((u) => ({ id: u.id, email: u.email, name: u.name, role: u.role, disabled: u.disabled, lastLogin: u.last_login_at ? new Date(u.last_login_at).toISOString() : null, twoFactor: !!u.two_factor_enabled }));
}

/** Built-in roles first, then the ones admins made, each with how many people hold it. */
export async function listRoles() {
  const { BUILT_IN_ROLES } = await import('@/lib/permissions');
  const [custom, counts] = await Promise.all([
    db.selectFrom('roles').selectAll().orderBy('name').execute(),
    db.selectFrom('users').select(['role', (e) => e.fn.countAll<number>().as('n')]).groupBy('role').execute(),
  ]);
  const people = (id: string) => Number(counts.find((c) => c.role === id)?.n ?? 0);
  return [
    ...Object.entries(BUILT_IN_ROLES).map(([id, r]) => ({ id, name: r.label, description: r.description, permissions: r.permissions as Record<string, string[]>, builtIn: true, people: people(id) })),
    ...custom.map((r) => ({ id: r.id, name: r.name, description: r.description, permissions: r.permissions as Record<string, string[]>, builtIn: false, people: people(r.id) })),
  ];
}

export async function listSchedules() {
  const rows = await db.selectFrom('schedules').selectAll().orderBy('created_at').execute();
  return rows.map((s) => ({
    id: s.id, name: s.name, tester: s.tester_id, targets: s.target_ids, suite: s.suite_id, sheet: s.sheet_id, repeat: s.repeat, concurrency: s.concurrency,
    every: s.every as 'hourly' | 'daily' | 'weekly', atMinute: s.at_minute, days: s.days, enabled: s.enabled,
    nextRun: s.next_run_at ? new Date(s.next_run_at).toISOString() : null, lastRun: s.last_run_at ? new Date(s.last_run_at).toISOString() : null, lastBatch: s.last_batch_id,
  }));
}
