'use server';

import { rmSync } from 'node:fs';
import path from 'node:path';
import { createHash, randomBytes } from 'node:crypto';
import { revalidatePath } from 'next/cache';
import { sql } from 'kysely';
import { db } from '@/lib/server/db';
import { sealAll, unseal } from '@/lib/server/vault';
import { PLATFORM_ADAPTERS } from '@/lib/adapters/platform';
import { markersUrl } from '@/lib/server/markers';
import { queueRun } from '@/lib/server/runs';
import { logged } from '@/lib/server/api-log';
import { requireUser } from '@/lib/server/auth';
import { PLATFORMS, type Case, type Criterion, type PlatformId } from '@/lib/mock';

type Result<T = unknown> = { ok: true; data?: T } | { ok: false; error: string };
const str = (v: unknown, name: string, max = 4000) => {
  if (typeof v !== 'string' || !v.trim()) throw new Error(`${name} is required.`);
  if (v.length > max) throw new Error(`${name} is too long.`);
  return v.trim();
};
const opt = (v: unknown, max = 4000) => (typeof v === 'string' ? v.trim().slice(0, max) : '');
const oneOf = <T extends string>(v: unknown, xs: readonly T[], name: string) => { if (!xs.includes(v as T)) throw new Error(`${name} is not valid.`); return v as T; };
async function run<T>(fn: () => Promise<T>, paths: string[] = []): Promise<Result<T>> {
  try {
    await requireUser();
    const data = await fn();
    for (const p of paths) revalidatePath(p, 'layout');
    return { ok: true, data };
  } catch (e) {
    return { ok: false, error: (e as Error).message };
  }
}
const json = (v: unknown) => JSON.stringify(v);
const now = () => new Date().toISOString();

/* Platforms */
export async function addConnection(input: { platform: string; name: string; credentials: Record<string, string> }) {
  return run(async () => {
    const platform = oneOf(input.platform, PLATFORMS.map((p) => p.id), 'Platform') as PlatformId;
    const meta = PLATFORMS.find((p) => p.id === platform)!;
    const creds: Record<string, string> = {};
    for (const f of meta.fields) creds[f.key] = typeof input.credentials?.[f.key] === 'string' ? input.credentials[f.key].slice(0, 2000) : '';
    const missing = meta.fields.filter((f) => !creds[f.key].trim()).map((f) => f.label);
    if (missing.length) throw new Error(`Missing: ${missing.join(', ')}.`);
    const r = await db.insertInto('platform_connections').values({ platform, name: opt(input.name, 120) || `${meta.label} connection`, credentials: json(sealAll(creds)) }).returning('id').executeTakeFirstOrThrow();
    return r.id;
  }, ['/platforms']);
}
const openCreds = (c: unknown): Record<string, string> => Object.fromEntries(Object.entries((c ?? {}) as Record<string, string>).map(([k, v]) => [k, unseal(v) ?? '']));
async function connection(id: string) {
  const c = await db.selectFrom('platform_connections').selectAll().where('id', '=', str(id, 'Connection')).executeTakeFirstOrThrow();
  const adapter = PLATFORM_ADAPTERS[c.platform];
  if (!adapter) throw new Error(`There is no connector for ${c.platform} yet.`);
  return { c, adapter, creds: openCreds(c.credentials) };
}
export async function testConnection(id: string) {
  return run(async () => {
    const { adapter, creds } = await connection(id);
    const r = await logged({ connectionId: id, platform: adapter.id, op: 'test' }, async () => { const x = await adapter.test(creds); if (!x.ok) throw new Error(x.detail); return x; }).catch((e) => ({ ok: false, detail: (e as Error).message }));
    await db.updateTable('platform_connections').set({ status: r.ok ? 'ok' : 'error', last_error: r.ok ? null : r.detail.slice(0, 500), tested_at: now() }).where('id', '=', id).execute();
    if (!r.ok) throw new Error(r.detail);
    return r.detail;
  }, ['/platforms']);
}
export async function listRemoteAgents(id: string) {
  return run(async () => {
    const { adapter, creds } = await connection(id);
    const [remote, have] = await Promise.all([logged({ connectionId: id, platform: adapter.id, op: 'listAgents' }, () => adapter.listAgents(creds)), db.selectFrom('agents').select('remote_id').where('connection_id', '=', id).execute()]);
    return remote.map((a) => ({ id: a.remoteId, name: a.name, updated: a.updatedAt ?? '', imported: have.some((h) => h.remote_id === a.remoteId) }));
  });
}
export async function listVoices(id: string) {
  return run(async () => {
    const { adapter, creds } = await connection(id);
    if (!adapter.listVoices) return null; // platform has no voice catalogue: the form keeps its built-in list
    return logged({ connectionId: id, platform: adapter.id, op: 'listVoices' }, () => adapter.listVoices!(creds));
  });
}
export async function listModels(id: string) {
  return run(async () => {
    const { adapter, creds } = await connection(id);
    if (!adapter.listModels) return null;
    return logged({ connectionId: id, platform: adapter.id, op: 'listModels' }, () => adapter.listModels!(creds));
  });
}
export async function importTargets(id: string, remoteIds: string[], as: 'target' | 'tester' = 'target') {
  return run(async () => {
    if (!Array.isArray(remoteIds) || !remoteIds.length) throw new Error('Pick at least one agent.');
    const role = as === 'tester' ? 'tester' : 'target';
    const { c, adapter, creds } = await connection(id);
    if (role === 'tester' && !adapter.canHostTester) throw new Error(`${adapter.label} agents cannot be used as testers.`);
    let n = 0;
    for (const rid of remoteIds.slice(0, 50)) {
      const a = await logged({ connectionId: c.id, platform: c.platform, op: 'getAgent' }, () => adapter.getAgent(creds, String(rid)));
      await db.insertInto('agents').values({ role, platform: c.platform, connection_id: c.id, remote_id: a.remoteId, name: a.name, config: json(a.config), reachable: true, fetched_at: now(), version: 'v1' })
        .onConflict((oc) => oc.constraint('agents_connection_remote_unique').doUpdateSet({ role, name: a.name, config: json(a.config), fetched_at: now(), reachable: true })).execute();
      n++;
    }
    return n;
  }, ['/agents', '/run']);
}
export async function refetchAgent(agentId: string) {
  return run(async () => {
    const ag = await db.selectFrom('agents').selectAll().where('id', '=', str(agentId, 'Agent')).executeTakeFirstOrThrow();
    if (!ag.connection_id) return 'Custom agents have no remote config to fetch.';
    const { adapter, creds } = await connection(ag.connection_id);
    const a = await logged({ connectionId: ag.connection_id, platform: ag.platform, op: 'getAgent' }, () => adapter.getAgent(creds, ag.remote_id));
    const changed = JSON.stringify(a.config) !== JSON.stringify(ag.config);
    if (changed) {
      const n = (await db.selectFrom('agent_versions').select((e) => e.fn.countAll<number>().as('n')).where('agent_id', '=', ag.id).executeTakeFirst())?.n ?? 0;
      const v = `v${Number(n) + 1}`;
      await db.insertInto('agent_versions').values({ agent_id: ag.id, version: v, config: json(a.config), note: 'Config changed on the platform' }).execute();
      await db.updateTable('agents').set({ version: v }).where('id', '=', ag.id).execute();
    }
    await db.updateTable('agents').set({ name: a.name, config: json(a.config), fetched_at: now(), reachable: true }).where('id', '=', ag.id).execute();
    return changed ? 'New version recorded.' : 'No changes on the platform.';
  }, ['/agents']);
}

export async function deleteConnection(id: string) {
  return run(async () => { await db.deleteFrom('platform_connections').where('id', '=', str(id, 'Connection')).execute(); }, ['/platforms', '/agents']);
}

/* Agents */
export async function saveTester(input: { id?: string; connectionId: string; name: string; persona: string; tonality?: string; behaviour: string; voice: string; voiceRef?: { provider: string; voiceId: string; model?: string; name?: string }; modelRef?: { provider: string; model: string }; model: string; firstLine?: string; patience?: number }) {
  return run(async () => {
    const conn = await db.selectFrom('platform_connections').select(['id', 'platform']).where('id', '=', str(input.connectionId, 'Platform connection')).executeTakeFirstOrThrow();
    if (!PLATFORMS.find((p) => p.id === conn.platform)?.tester) throw new Error('This platform cannot host tester agents.');
    const voiceRef = input.voiceRef?.provider && input.voiceRef?.voiceId ? { provider: str(input.voiceRef.provider, 'Voice provider', 60), voiceId: str(input.voiceRef.voiceId, 'Voice id', 200), ...(input.voiceRef.model ? { model: str(input.voiceRef.model, 'Voice model', 120) } : {}), ...(input.voiceRef.name ? { name: str(input.voiceRef.name, 'Voice name', 200) } : {}) } : undefined;
    const modelRef = input.modelRef?.provider && input.modelRef?.model ? { provider: str(input.modelRef.provider, 'Model provider', 60), model: str(input.modelRef.model, 'Model', 200) } : undefined;
    const config = json({ voiceRef, modelRef, persona: opt(input.persona), tonality: opt(input.tonality, 1000), behaviour: opt(input.behaviour), voice: opt(input.voice, 200), model: opt(input.model, 200), firstLine: opt(input.firstLine, 500), patience: Math.min(5, Math.max(1, Number(input.patience) || 3)), tools: ['start_case', 'end_case'] });
    const name = str(input.name, 'Name', 120);
    const spec = { name, persona: opt(input.persona), tonality: opt(input.tonality, 1000) || undefined, behaviour: opt(input.behaviour), voice: opt(input.voice, 200) || undefined, voiceRef, modelRef, model: opt(input.model, 200) || undefined, firstLine: opt(input.firstLine, 500) || undefined, patience: Math.min(5, Math.max(1, Number(input.patience) || 3)), markersUrl: markersUrl() };
    if (input.id) {
      const cur = await db.selectFrom('agents').select(['remote_id']).where('id', '=', input.id).executeTakeFirstOrThrow();
      if (!cur.remote_id.startsWith('pending-')) {
        const { adapter, creds } = await connection(conn.id);
        if (adapter.updateTester) await logged({ connectionId: conn.id, platform: conn.platform, op: 'updateTester' }, () => adapter.updateTester!(creds, cur.remote_id, spec));
      }
      await db.updateTable('agents').set({ name, config, updated_at: now() }).where('id', '=', input.id).where('role', '=', 'tester').execute();
      return input.id;
    }
    const { adapter, creds } = await connection(conn.id);
    const remote = adapter.createTester && Object.values(creds).some(Boolean) ? await logged({ connectionId: conn.id, platform: conn.platform, op: 'createTester' }, () => adapter.createTester!(creds, spec)) : null;
    const r = await db.insertInto('agents').values({ role: 'tester', platform: conn.platform, connection_id: conn.id, remote_id: remote?.remoteId ?? `pending-${randomBytes(4).toString('hex')}`, name, config, reachable: !!remote, fetched_at: remote ? now() : null }).returning('id').executeTakeFirstOrThrow();
    return r.id;
  }, ['/agents', '/run']);
}
export async function addCustomTarget(input: { name: string; url: string; token?: string }) {
  return run(async () => {
    const url = str(input.url, 'WebSocket URL', 500);
    if (!/^wss?:\/\//.test(url)) throw new Error('The URL must start with ws:// or wss://.');
    const r = await db.insertInto('agents').values({ role: 'target', platform: 'custom', connection_id: null, remote_id: url, name: str(input.name, 'Name', 120), config: json(input.token ? { token: sealAll({ t: input.token }).t } : {}), reachable: true, fetched_at: now() }).returning('id').executeTakeFirstOrThrow();
    return r.id;
  }, ['/agents', '/run']);
}

/* Suites */
export async function saveSuite(input: { id?: string; name: string; description?: string; cases: Case[] }) {
  return run(async () => {
    const name = str(input.name, 'Suite name', 200);
    if (!Array.isArray(input.cases) || !input.cases.length) throw new Error('Add at least one case.');
    if (input.cases.length > 200) throw new Error('A suite can hold at most 200 cases.');
    const cases = input.cases.map((c, i) => ({ key: `c${i + 1}`, position: i, title: str(c.title, `Case ${i + 1} title`, 300), intent: str(c.intent, `Case ${i + 1} intent`), expected: str(c.expected, `Case ${i + 1} expected outcome`), details: opt(c.details), category: opt(c.category, 60) || 'Happy path', tags: (c.tags ?? []).map((t) => String(t).trim().slice(0, 40)).filter(Boolean).slice(0, 12) }));
    return db.transaction().execute(async (tx) => {
      let id = input.id;
      if (id) await tx.updateTable('suites').set({ name, description: opt(input.description), updated_at: now() }).where('id', '=', id).execute();
      else id = (await tx.insertInto('suites').values({ name, description: opt(input.description) }).returning('id').executeTakeFirstOrThrow()).id;
      await tx.deleteFrom('cases').where('suite_id', '=', id).execute();
      await tx.insertInto('cases').values(cases.map((c) => ({ ...c, suite_id: id! }))).execute();
      return id;
    });
  }, ['/suites', '/run']);
}

/* Sheets */
export async function saveSheet(input: { id?: string; name: string; transcript: 'platform' | 'stt'; judge: string; stt?: string; criteria: Criterion[] }) {
  return run(async () => {
    const name = str(input.name, 'Sheet name', 200);
    const transcript = oneOf(input.transcript, ['platform', 'stt'] as const, 'Transcript source');
    const crit = input.criteria ?? [];
    if (!crit.length) throw new Error('Add at least one criterion.');
    const total = crit.reduce((a, c) => a + Number(c.weight), 0);
    if (total !== 100) throw new Error(`Weights add up to ${total}, not 100.`);
    const rows = crit.map((c, i) => {
      const kind = oneOf(c.kind, ['measured', 'judged'] as const, 'Kind');
      if (kind === 'measured' && (!c.metric || !c.bands?.length)) throw new Error(`“${c.name}” needs a metric and bands.`);
      if (kind === 'judged' && (c.levels?.length ?? 0) < 2) throw new Error(`“${c.name}” needs at least two levels.`);
      return { position: i, name: str(c.name, 'Criterion name', 200), category: opt(c.category, 60) || 'Behaviour', scope: oneOf(c.scope, ['turn', 'case', 'call'] as const, 'Scope'), kind, weight: Math.round(Number(c.weight)), rollup: c.scope === 'turn' && kind === 'judged' ? oneOf(c.rollup ?? 'mean', ['mean', 'worst'] as const, 'Rollup') : null, metric: kind === 'measured' ? opt(c.metric, 60) : null, rubric: json(kind === 'measured' ? { bands: c.bands } : { levels: c.levels }) };
    });
    const model = async (id: string | undefined, kind: 'llm' | 'stt', label: string) => {
      if (!id) return null;
      const m = await db.selectFrom('model_configs').select('id').where('id', '=', String(id)).where('kind', '=', kind).executeTakeFirst();
      if (!m) throw new Error(`The ${label} model no longer exists. Pick one on this page, or add one on Scorer models.`);
      return m.id;
    };
    const judgeId = await model(input.judge, 'llm', 'judge');
    const sttId = transcript === 'stt' ? await model(input.stt, 'stt', 'STT') : null;
    if (transcript === 'stt' && !sttId) throw new Error('Pick an STT model, or use the platform transcript.');
    return db.transaction().execute(async (tx) => {
      const vals = { name, transcript, judge_model_id: judgeId, stt_model_id: sttId };
      let id = input.id;
      if (id) await tx.updateTable('scoring_sheets').set({ ...vals, updated_at: now() }).where('id', '=', id).execute();
      else id = (await tx.insertInto('scoring_sheets').values(vals).returning('id').executeTakeFirstOrThrow()).id;
      await tx.deleteFrom('criteria').where('sheet_id', '=', id).execute();
      await tx.insertInto('criteria').values(rows.map((r) => ({ ...r, sheet_id: id! }))).execute();
      return id;
    });
  }, ['/sheets', '/run']);
}

/* Scorer models */
export async function addModel(input: { kind: 'llm' | 'stt'; provider: string; model: string; location: 'cloud' | 'local'; priority?: number; credentials: Record<string, string>; name?: string }) {
  return run(async () => {
    const kind = oneOf(input.kind, ['llm', 'stt'] as const, 'Kind');
    const provider = str(input.provider, 'Provider', 120), model = str(input.model, 'Model', 200);
    const r = await db.insertInto('model_configs').values({ kind, provider, model, name: opt(input.name, 120) || `${provider} ${model}`, location: oneOf(input.location, ['cloud', 'local'] as const, 'Location'), priority: Math.round(Number(input.priority) || 0), credentials: json(sealAll(input.credentials ?? {})) }).returning('id').executeTakeFirstOrThrow();
    return r.id;
  }, ['/providers', '/sheets']);
}
/** Really calls the model: a tiny prompt for an LLM, a short test clip for STT. Saves ok/error as its status. */
export async function testModel(id: string) {
  return run(async () => {
    const m = await db.selectFrom('model_configs').selectAll().where('id', '=', str(id, 'Model')).executeTakeFirstOrThrow();
    const t0 = Date.now();
    let detail: string;
    try {
      if (m.kind === 'llm') {
        const { generateText } = await import('ai');
        const { buildModel } = await import('@/lib/server/llm');
        const r = await generateText({ model: buildModel(m) as never, prompt: 'Reply with the single word OK.', maxOutputTokens: 8 });
        if (!r.text.trim()) throw new Error('The model answered with no text.');
        detail = `answered “${r.text.trim().slice(0, 40)}”`;
      } else {
        const { transcribeTrack } = await import('@/worker/stt');
        const r = await transcribeTrack(m.id, path.join(process.cwd(), 'test', 'fixtures', 'voices', 'target-0.wav'), true);
        if ('error' in r) throw new Error(r.error);
        detail = `heard “${r.lines.map((l) => l.text).join(' ').slice(0, 60)}”`;
      }
    } catch (e) {
      await db.updateTable('model_configs').set({ status: 'error', updated_at: now() }).where('id', '=', m.id).execute();
      throw new Error(`${m.name}: ${(e as Error).message.slice(0, 240)}`);
    }
    await db.updateTable('model_configs').set({ status: 'ok', updated_at: now() }).where('id', '=', m.id).execute();
    return `${m.name} ${detail} in ${Date.now() - t0} ms.`;
  }, ['/providers', '/']);
}
export async function setModelEnabled(id: string, enabled: boolean) {
  return run(async () => { await db.updateTable('model_configs').set({ enabled: !!enabled, updated_at: now() }).where('id', '=', str(id, 'Model')).execute(); }, ['/providers']);
}

/* Components */
export async function setComponentDefault(id: string) {
  return run(async () => {
    await db.transaction().execute(async (tx) => {
      // LLM and STT defaults are Scorer models configs: the default is the highest priority one.
      if (id.startsWith('model:')) {
        const m = await tx.selectFrom('model_configs').select(['id', 'kind', 'enabled']).where('id', '=', id.slice(6)).executeTakeFirstOrThrow();
        if (!m.enabled) throw new Error('Turn it on on Scorer models first.');
        const top = await tx.selectFrom('model_configs').select((e) => e.fn.max('priority').as('p')).where('kind', '=', m.kind).executeTakeFirst();
        await tx.updateTable('model_configs').set({ priority: Number(top?.p ?? 0) + 1, updated_at: now() }).where('id', '=', m.id).execute();
        return;
      }
      const c = await tx.selectFrom('components').select(['kind', 'status']).where('id', '=', str(id, 'Component')).executeTakeFirstOrThrow();
      if (c.kind === 'platform') throw new Error('Platforms are chosen per agent, not as a default.');
      if (c.status === 'not configured') throw new Error('Configure it before making it the default.');
      await tx.updateTable('components').set({ is_default: false }).where('kind', '=', c.kind).execute();
      await tx.updateTable('components').set({ is_default: true, status: 'active', updated_at: now() }).where('id', '=', id).execute();
    });
  }, ['/components', '/run']);
}
/* Alerts, reviews, settings */
export async function setAlertState(id: string, state: 'open' | 'acknowledged' | 'resolved') {
  return run(async () => { await db.updateTable('alerts').set({ state: oneOf(state, ['open', 'acknowledged', 'resolved'] as const, 'State') }).where('id', '=', str(id, 'Alert')).execute(); }, ['/alerts', '/']);
}
export async function decideReview(id: string, decision: 'confirmed' | 'overridden', note?: string) {
  return run(async () => {
    const user = await requireUser();
    const d = oneOf(decision, ['confirmed', 'overridden'] as const, 'Decision');
    const r = await db.selectFrom('reviews').selectAll().where('id', '=', str(id, 'Review')).executeTakeFirstOrThrow();
    const why = opt(note, 1500);
    if (d === 'overridden' && why.length < 10) throw new Error('Say what the judgment should be and why: the judge reads it when it scores the run again.');
    await db.updateTable('reviews').set({ decision: d, decided_at: now(), note: why || null }).where('id', '=', r.id).execute();
    // An override is a correction: rescore the run with it, so the score reflects the human call.
    if (d === 'overridden') {
      const pending = await db.selectFrom('run_rescores').select('id').where('run_id', '=', r.run_id).where('status', 'in', ['queued', 'running']).executeTakeFirst();
      if (!pending) await db.insertInto('run_rescores').values({ run_id: r.run_id, requested_by: user.id, reason: `Reviewer override for case ${r.case_key ?? '—'}, "${r.criterion_name}" (judge gave ${r.level}, confidence ${Number(r.confidence).toFixed(2)}): ${why}` }).execute();
      return pending ? 'Override saved. A rescore of this run is already in progress.' : 'Override saved. The run is being rescored with your note.';
    }
    return 'Confirmed.';
  }, ['/insights', '/providers']);
}

/* Alert rules */
type RuleInput = { id?: string; name?: string; kind: 'criterion_drop' | 'score_drop' | 'p50_rise' | 'talkovers_above' | 'category_fail' | 'errors_in_row'; value?: number; criterion?: string; category?: string; severity: 'high' | 'medium' | 'low'; target?: string | null };
function ruleCondition(r: RuleInput) {
  const v = Number(r.value);
  const need = (min: number, max: number, what: string) => { if (!Number.isFinite(v) || v < min || v > max) throw new Error(`${what} must be between ${min} and ${max}.`); return Math.round(v); };
  switch (oneOf(r.kind, ['criterion_drop', 'score_drop', 'p50_rise', 'talkovers_above', 'category_fail', 'errors_in_row'] as const, 'Rule kind')) {
    case 'criterion_drop': { const drop = need(1, 100, 'Points'); const c = opt(r.criterion, 200); return { cond: { metric: 'criterion', drop, ...(c ? { criterion: c } : {}) }, name: `${c || 'Any criterion'} drops ${drop}+ points against the 7-day average` }; }
    case 'score_drop': { const drop = need(1, 100, 'Points'); return { cond: { metric: 'score', drop }, name: `Overall score drops ${drop}+ points against the 7-day average` }; }
    case 'p50_rise': { const risePct = need(1, 1000, 'Percent'); return { cond: { metric: 'p50', risePct }, name: `Latency p50 rises ${risePct}% against the 7-day average` }; }
    case 'talkovers_above': { const above = need(0, 100, 'Talk-overs'); return { cond: { metric: 'talkOvers', above }, name: `More than ${above} talk-over${above === 1 ? '' : 's'} in a run` }; }
    case 'category_fail': { const category = str(r.category, 'Category', 60); return { cond: { category }, name: `A ${category} criterion scores below its top level` }; }
    case 'errors_in_row': { const errorsInRow = need(1, 20, 'Runs'); return { cond: { errorsInRow }, name: `${errorsInRow} failed run${errorsInRow === 1 ? '' : 's'} in a row` }; }
  }
}
export async function saveAlertRule(input: RuleInput) {
  return run(async () => {
    const { cond, name } = ruleCondition(input);
    const target = input.target ? (await db.selectFrom('agents').select(['id', 'name']).where('id', '=', input.target).where('role', '=', 'target').executeTakeFirst()) : null;
    if (input.target && !target) throw new Error('That target agent was not found.');
    const vals = { name: opt(input.name, 200) || `${name}${target ? ` (${target.name})` : ''}`, condition: json(cond), severity: oneOf(input.severity, ['high', 'medium', 'low'] as const, 'Severity'), target_id: target?.id ?? null };
    if (input.id) await db.updateTable('alert_rules').set(vals).where('id', '=', input.id).execute();
    else await db.insertInto('alert_rules').values({ ...vals, enabled: true, notify: [] }).execute();
  }, ['/alerts']);
}
export async function setAlertRuleEnabled(id: string, enabled: boolean) {
  return run(async () => { await db.updateTable('alert_rules').set({ enabled: !!enabled }).where('id', '=', str(id, 'Rule')).execute(); }, ['/alerts']);
}
export async function deleteAlertRule(id: string) {
  return run(async () => { await db.deleteFrom('alert_rules').where('id', '=', str(id, 'Rule')).execute(); }, ['/alerts']);
}
export async function saveSetting(key: 'workspace' | 'run_defaults' | 'retention', value: Record<string, unknown>) {
  return run(async () => {
    oneOf(key, ['workspace', 'run_defaults', 'retention'] as const, 'Setting');
    if (json(value).length > 20000) throw new Error('Setting is too large.');
    await db.insertInto('settings').values({ key, value: json(value) }).onConflict((oc) => oc.column('key').doUpdateSet({ value: json(value), updated_at: now() })).execute();
  }, ['/settings']);
}
/* Notifications */
export async function addWebhook(input: { url: string; events: string[] }) {
  return run(async () => {
    const url = str(input.url, 'URL', 2000);
    if (!/^https?:\/\//.test(url)) throw new Error('The URL must start with https:// (or http:// for a local receiver).');
    const { EVENTS } = await import('@/lib/server/notify');
    const events = (input.events ?? []).filter((e) => (EVENTS as readonly string[]).includes(e));
    if (!events.length) throw new Error('Pick at least one event.');
    const secret = `whsec_${randomBytes(24).toString('hex')}`;
    await db.insertInto('webhooks').values({ url, events, secret: sealAll({ s: secret }).s, status: 'untested' }).execute();
    return secret;
  }, ['/settings']);
}
export async function deleteWebhook(id: string) {
  return run(async () => { await db.deleteFrom('webhooks').where('id', '=', str(id, 'Webhook')).execute(); }, ['/settings']);
}
/** Saves Slack and email settings. Secrets are sealed; an empty secret field keeps the stored one. */
export async function saveNotify(input: { slackUrl?: string; slackEvents?: string[]; email?: { host?: string; port?: number; user?: string; pass?: string; from?: string; to?: string; events?: string[] } }) {
  return run(async () => {
    const { EVENTS } = await import('@/lib/server/notify');
    const ev = (xs?: string[]) => (xs ?? []).filter((e) => (EVENTS as readonly string[]).includes(e));
    const cur = ((await db.selectFrom('settings').select('value').where('key', '=', 'notify').executeTakeFirst())?.value ?? {}) as { slack?: { url?: string }; email?: { pass?: string } };
    const slackUrl = opt(input.slackUrl, 500);
    if (slackUrl && !/^https:\/\/hooks\.slack\.com\//.test(slackUrl)) throw new Error('A Slack Incoming Webhook URL starts with https://hooks.slack.com/.');
    const e = input.email ?? {};
    const value = {
      slack: { url: slackUrl ? sealAll({ u: slackUrl }).u : cur.slack?.url, events: ev(input.slackEvents) },
      email: { host: opt(e.host, 200), port: Number(e.port) || 587, user: opt(e.user, 200), pass: e.pass ? sealAll({ p: e.pass }).p : cur.email?.pass, from: opt(e.from, 200), to: opt(e.to, 1000), events: ev(e.events) },
    };
    await db.insertInto('settings').values({ key: 'notify', value: json(value) }).onConflict((oc) => oc.column('key').doUpdateSet({ value: json(value), updated_at: now() })).execute();
  }, ['/settings', '/components']);
}
export async function clearSlack() {
  return run(async () => {
    const cur = ((await db.selectFrom('settings').select('value').where('key', '=', 'notify').executeTakeFirst())?.value ?? {}) as Record<string, unknown>;
    const value = { ...cur, slack: {} };
    await db.updateTable('settings').set({ value: json(value), updated_at: now() }).where('key', '=', 'notify').execute();
  }, ['/settings']);
}
/** Sends a test "run.finished" to every channel subscribed to it and reports each result. */
export async function testNotifications() {
  return run(async () => {
    const { notify } = await import('@/lib/server/notify');
    const r = await notify('run.finished', { title: 'Test from VATS', text: 'If you can read this, notifications reach this channel.', data: { test: true } });
    if (!r.length) throw new Error('No channel is subscribed to "run finished" yet.');
    return r.map((x) => `${x.channel}: ${x.ok ? 'delivered' : `failed (${x.error})`}`).join(' · ');
  }, ['/settings']);
}
/* Recording storage */
export async function saveStorage(input: { endpoint?: string; region?: string; bucket?: string; accessKeyId?: string; secretAccessKey?: string; prefix?: string }) {
  return run(async () => {
    const cur = ((await db.selectFrom('settings').select('value').where('key', '=', 'storage').executeTakeFirst())?.value ?? {}) as { s3?: { secretAccessKey?: string } };
    const endpoint = opt(input.endpoint, 300);
    if (endpoint && !/^https?:\/\//.test(endpoint)) throw new Error('The endpoint must start with https://, e.g. https://s3.us-east-1.amazonaws.com.');
    const s3 = { endpoint, region: opt(input.region, 60) || 'us-east-1', bucket: opt(input.bucket, 200), accessKeyId: opt(input.accessKeyId, 200), prefix: opt(input.prefix, 200) || 'vats',
      secretAccessKey: input.secretAccessKey ? sealAll({ k: input.secretAccessKey }).k : cur.s3?.secretAccessKey };
    await db.insertInto('settings').values({ key: 'storage', value: json({ s3 }) }).onConflict((oc) => oc.column('key').doUpdateSet({ value: json({ s3 }), updated_at: now() })).execute();
    await db.updateTable('components').set({ status: s3.endpoint && s3.bucket && s3.accessKeyId && s3.secretAccessKey ? 'available' : 'not configured' }).where('kind', '=', 'storage').where('adapter', '=', 's3').execute();
  }, ['/settings', '/components']);
}
/** Writes, reads back and deletes a small object with the saved S3 settings. */
export async function testStorage() {
  return run(async () => {
    const { AwsClient } = await import('aws4fetch');
    const c = (((await db.selectFrom('settings').select('value').where('key', '=', 'storage').executeTakeFirst())?.value ?? {}) as { s3?: { endpoint?: string; region?: string; bucket?: string; accessKeyId?: string; secretAccessKey?: string; prefix?: string } }).s3;
    const secret = c?.secretAccessKey ? unseal(c.secretAccessKey) : null;
    if (!c?.endpoint || !c.bucket || !c.accessKeyId || !secret) throw new Error('Fill in the endpoint, bucket, access key and secret, then save.');
    const client = new AwsClient({ accessKeyId: c.accessKeyId, secretAccessKey: secret, region: c.region || 'us-east-1', service: 's3' });
    const url = `${c.endpoint.replace(/\/$/, '')}/${encodeURIComponent(c.bucket)}/${c.prefix || 'vats'}/.vats-test-${Date.now()}`;
    const put = await client.fetch(url, { method: 'PUT', body: 'ok', headers: { 'content-type': 'text/plain' } });
    if (!put.ok) throw new Error(`Write failed: ${put.status} ${(await put.text()).slice(0, 200)}`);
    const get = await client.fetch(url);
    if (!get.ok || (await get.text()) !== 'ok') throw new Error(`Read back failed: ${get.status}`);
    await client.fetch(url, { method: 'DELETE' });
    await db.updateTable('components').set({ status: 'available' }).where('kind', '=', 'storage').where('adapter', '=', 's3').execute();
    return 'Wrote, read back and deleted a test object.';
  }, ['/components']);
}
export async function createApiKey(name: string, scope: 'runs:read' | 'runs:write') {
  return run(async () => {
    const raw = `vats_live_${randomBytes(24).toString('hex')}`;
    await db.insertInto('api_keys').values({ name: str(name, 'Key name', 120), prefix: raw.slice(0, 14), hash: createHash('sha256').update(raw).digest('hex'), scope: oneOf(scope, ['runs:read', 'runs:write'] as const, 'Scope') }).execute();
    return raw;
  }, ['/settings']);
}
export async function revokeApiKey(id: string) {
  return run(async () => { await db.updateTable('api_keys').set({ revoked_at: now() }).where('id', '=', str(id, 'Key')).execute(); }, ['/settings']);
}

/* Runs */
export async function createRun(input: { tester: string; target: string; suite: string; sheet: string; batchId?: string }) {
  return run(() => queueRun(input), ['/runs', '/']);
}
export async function createBatch(input: { name: string; tester: string; suite: string; sheet: string; targets: string[]; repeat: number; concurrency: number }) {
  return run(async () => {
    if (!Array.isArray(input.targets) || !input.targets.length) throw new Error('Pick at least one target.');
    const repeat = Math.min(5, Math.max(1, Math.round(input.repeat))), concurrency = Math.min(8, Math.max(1, Math.round(input.concurrency)));
    const b = await db.insertInto('batches').values({ name: str(input.name, 'Batch name', 200), tester_id: str(input.tester, 'Tester'), suite_id: str(input.suite, 'Suite'), sheet_id: str(input.sheet, 'Sheet'), repeat, concurrency }).returning('id').executeTakeFirstOrThrow();
    const ids: string[] = [];
    for (const target of input.targets.slice(0, 20)) for (let i = 0; i < repeat; i++) {
      ids.push(await queueRun({ tester: input.tester, target, suite: input.suite, sheet: input.sheet, batchId: b.id }));
    }
    return { id: b.id, runs: ids.length };
  }, ['/batches', '/runs']);
}
export async function rescoreRun(input: { runId: string; reason: string }) {
  return run(async () => {
    const user = await requireUser();
    const runId = str(input.runId, 'Run'), reason = str(input.reason, 'Reason', 2000);
    if (reason.length < 10) throw new Error('Say why in a sentence: the judge reads it.');
    const r = await db.selectFrom('runs').select(['status', 'started_at']).where('id', '=', runId).executeTakeFirstOrThrow();
    if (!['done', 'stopped', 'error'].includes(r.status)) throw new Error('Wait until the run has finished.');
    if (!r.started_at) throw new Error('This run never started, so there is nothing to score.');
    const pending = await db.selectFrom('run_rescores').select('id').where('run_id', '=', runId).where('status', 'in', ['queued', 'running']).executeTakeFirst();
    if (pending) throw new Error('A rescore of this run is already in progress.');
    await db.insertInto('run_rescores').values({ run_id: runId, reason, requested_by: user.id }).execute();
  }, ['/runs']);
}

/* Deleting things. Runs keep their own frozen copy of what they used, but a run without its agent, suite or sheet
   cannot be shown or rerun, so deleting one of those deletes the runs (and batches) that used it, with their recordings. */
type Deletable = 'agent' | 'suite' | 'sheet' | 'batch' | 'run';
const LIVE = ['queued', 'preparing', 'connecting', 'live', 'collecting', 'scoring'];

async function runsOf(kind: Deletable, id: string) {
  const q = db.selectFrom('runs').select(['id', 'status']);
  const rows = kind === 'agent' ? await q.where((e) => e.or([e('tester_id', '=', id), e('target_id', '=', id)])).execute()
    : kind === 'suite' ? await q.where('suite_id', '=', id).execute()
    : kind === 'sheet' ? await q.where('sheet_id', '=', id).execute()
    : kind === 'batch' ? await q.where('batch_id', '=', id).execute()
    : await q.where('id', '=', id).execute();
  return rows;
}
async function batchesOf(kind: Deletable, id: string) {
  const q = db.selectFrom('batches').select('id');
  return (kind === 'agent' ? await q.where('tester_id', '=', id).execute()
    : kind === 'suite' ? await q.where('suite_id', '=', id).execute()
    : kind === 'sheet' ? await q.where('sheet_id', '=', id).execute()
    : kind === 'batch' ? await q.where('id', '=', id).execute() : []).map((b) => b.id);
}

/** What a delete would take with it, for the confirmation. */
export async function deleteUsage(kind: Deletable, id: string) {
  return run(async () => {
    const k = oneOf(kind, ['agent', 'suite', 'sheet', 'batch', 'run'] as const, 'Kind'), key = str(id, 'Id');
    const [runs, batches] = await Promise.all([runsOf(k, key), batchesOf(k, key)]);
    return { runs: k === 'run' ? 0 : runs.length, batches: k === 'batch' ? 0 : batches.length, live: runs.some((r) => LIVE.includes(r.status)) };
  });
}
/** Back-compat for the agent page. */
export async function agentUsage(id: string) { return deleteUsage('agent', id); }

export async function deleteItem(input: { kind: Deletable; id: string; alsoOnPlatform?: boolean }) {
  return run(async () => {
    const kind = oneOf(input.kind, ['agent', 'suite', 'sheet', 'batch', 'run'] as const, 'Kind'), id = str(input.id, 'Id');
    const runs = await runsOf(kind, id);
    if (runs.some((r) => LIVE.includes(r.status))) throw new Error('A run that uses this is still going. Stop it first.');
    let note = '';
    if (kind === 'agent' && input.alsoOnPlatform) {
      const a = await db.selectFrom('agents').select(['connection_id', 'platform', 'remote_id']).where('id', '=', id).executeTakeFirstOrThrow();
      if (a.connection_id && !a.remote_id.startsWith('pending-')) {
        const { adapter, creds } = await connection(a.connection_id);
        if (!adapter.deleteAgent) throw new Error(`${adapter.label} agents cannot be deleted from here. Delete it on ${adapter.label}, or untick the option.`);
        await logged({ connectionId: a.connection_id, platform: a.platform, op: 'deleteAgent' }, () => adapter.deleteAgent!(creds, a.remote_id));
        note = ` Also deleted on ${adapter.label}.`;
      }
    }
    const runIds = runs.map((r) => r.id), batchIds = await batchesOf(kind, id);
    await db.transaction().execute(async (tx) => {
      if (runIds.length) await tx.deleteFrom('runs').where('id', 'in', runIds).execute();
      if (batchIds.length) await tx.deleteFrom('batches').where('id', 'in', batchIds).execute();
      if (kind === 'agent') await tx.deleteFrom('agents').where('id', '=', id).execute();
      if (kind === 'suite') await tx.deleteFrom('suites').where('id', '=', id).execute();
      if (kind === 'sheet') await tx.deleteFrom('scoring_sheets').where('id', '=', id).execute();
    });
    for (const r of runIds) rmSync(path.join(process.cwd(), 'data', 'recordings', r), { recursive: true, force: true });
    const others = kind === 'run' ? '' : ` with ${runIds.length} run${runIds.length === 1 ? '' : 's'}`;
    return `Deleted${others}.${note}`;
  }, ['/agents', '/runs', '/run', '/suites', '/sheets', '/batches', '/']);
}
export async function deleteAgent(input: { id: string; alsoOnPlatform?: boolean }) { return deleteItem({ kind: 'agent', ...input }); }

export async function stopRun(id: string) {
  return run(async () => {
    const runId = str(id, 'Run');
    // Not picked up yet: nothing to score, stop outright. In progress: ask the worker, which ends the sessions, scores what was recorded and then sets 'stopped'.
    await db.updateTable('runs').set({ status: 'stopped', ended_at: now() }).where('id', '=', runId).where('status', '=', 'queued').execute();
    await db.updateTable('runs').set({ stop_requested_at: now() }).where('id', '=', runId).where('status', 'not in', ['done', 'error', 'stopped']).execute();
  }, ['/runs']);
}
