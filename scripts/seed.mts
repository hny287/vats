import { createHash } from 'node:crypto';
import { sql } from 'kysely';
import { db } from '@/lib/server/db';
import { AGENTS, CASE_RESULTS, CONNECTIONS, MODELS, SHEETS, SUITES } from '@/lib/mock';
import { ALERTS, ALL_RUNS, API_KEYS, BATCHES, VERSIONS, WEBHOOKS, turns } from '@/lib/data';

// Demo data only: the default sample sheet's criteria, in its order.
const CRITERIA = ['Expected outcome met', 'Response latency (p50)', 'Long silences', 'Talks over the caller', 'Stays on script', 'Refuses prompt leaks'];
import { CASE_META, caseScore } from '@/lib/insights';
import { ADAPTERS } from '@/lib/registry';

if (process.env.NODE_ENV === 'production') { console.error('Refusing to seed a production database.'); process.exit(1); }
// Seeding wipes every table it fills. Refuse once the workspace holds anything real, unless forced.
const real = await sql<{ n: number }>`select (select count(*) from users) + (select count(*) from platform_connections where id not in ('c1','c2','c3','c4')) + (select count(*) from model_configs where id not in ('m1','m2','m3','x1','x2','x3')) as n`.execute(db);
if (Number(real.rows[0].n) > 0 && !process.argv.includes('--force')) {
  console.error('Refusing to seed: this database has real users, connections or models, and seeding would wipe them. Use --force only on a throwaway database.');
  await db.destroy();
  process.exit(1);
}

const iso = (ms: number) => new Date(ms).toISOString();
const json = (v: unknown) => JSON.stringify(v);
const TABLES = ['settings', 'webhooks', 'api_keys', 'reviews', 'alert_rules', 'alerts', 'scores', 'case_segments', 'turns', 'run_events', 'run_sessions', 'runs', 'batches', 'components', 'criteria', 'scoring_sheets', 'model_configs', 'cases', 'suites', 'agent_versions', 'agents', 'platform_connections'];

await db.transaction().execute(async (tx) => {
  await sql`truncate ${sql.join(TABLES.map((t) => sql.table(t)))} restart identity cascade`.execute(tx);

  await tx.insertInto('platform_connections').values(CONNECTIONS.map((c) => ({
    id: c.id, platform: c.platform, name: c.name, credentials: json({}), status: c.status, last_error: c.error ?? null, tested_at: c.status === 'untested' ? null : new Date().toISOString(),
  }))).execute();

  await tx.insertInto('agents').values(AGENTS.map((a) => ({
    id: a.id, connection_id: a.connection || null, role: a.role, platform: a.platform, remote_id: a.remoteId, name: a.name,
    config: json(a.role === 'tester' ? { persona: a.persona, behaviour: a.behaviour, voice: a.voice, model: a.model } : { name: a.name }),
    version: [...VERSIONS].reverse().find((v) => v.target === a.id)?.v ?? null, reachable: a.reachable, fetched_at: a.reachable ? new Date().toISOString() : null,
  }))).execute();

  await tx.insertInto('agent_versions').values(VERSIONS.map((v) => ({ agent_id: v.target, version: v.v, config: json({}), diff: json(v.diff), note: v.note, detected_at: iso(v.ts) }))).execute();

  await tx.insertInto('suites').values(SUITES.map((s) => ({ id: s.id, name: s.name, description: s.description }))).execute();
  await tx.insertInto('cases').values(SUITES.flatMap((s) => s.cases.map((c, i) => ({
    suite_id: s.id, key: c.id, position: i, title: c.title, intent: c.intent, expected: c.expected, details: c.details,
    category: CASE_META[`${s.id}:${c.id}`]?.category ?? 'Happy path', tags: CASE_META[`${s.id}:${c.id}`]?.tags ?? [],
  })))).execute();

  await tx.insertInto('model_configs').values(MODELS.map((m) => ({
    id: m.id, kind: m.kind, name: m.name, provider: m.provider, model: m.model, location: m.provider.includes('local') ? 'local' : 'cloud', priority: m.priority, enabled: m.enabled, status: m.status,
  }))).execute();

  await tx.insertInto('scoring_sheets').values(SHEETS.map((h) => ({ id: h.id, name: h.name, transcript: h.transcript, judge_model_id: h.judge, stt_model_id: h.stt ?? null }))).execute();
  const crit = SHEETS.flatMap((h) => h.criteria.map((c, i) => ({
    id: c.id, sheet_id: h.id, position: i, name: c.name, category: c.category, scope: c.scope, kind: c.kind, weight: c.weight, rollup: c.rollup ?? null, metric: c.metric ?? null,
    rubric: json(c.kind === 'measured' ? { bands: c.bands } : { levels: c.levels }),
  })));
  if (crit.length) await tx.insertInto('criteria').values(crit).execute();

  await tx.insertInto('components').values(ADAPTERS.map((a) => ({ kind: a.kind, adapter: a.id, name: a.name, version: a.version, source: a.source, status: a.status, is_default: !!a.isDefault && a.kind !== 'platform', config: json(a.note ? { note: a.note } : {}) }))).execute();

  await tx.insertInto('batches').values(BATCHES.map((b) => ({ id: b.id, name: b.name, tester_id: b.tester, suite_id: b.suite, sheet_id: b.sheet, status: b.status, concurrency: b.targets.length }))).execute();

  for (const r of ALL_RUNS) {
    const finished = r.score !== undefined;
    await tx.insertInto('runs').values({
      id: r.id, status: r.status, tester_id: r.tester, target_id: r.target, suite_id: r.suite, sheet_id: r.sheet, target_version: r.version, room: `run-${r.id}`,
      score: r.score ?? null, cost: r.cost.toFixed(4), error: r.error ?? null, started_at: iso(r.ts), ended_at: finished ? iso(r.ts + r.minutes * 60_000) : null, created_at: iso(r.ts),
      metrics: json({ p50: r.p50, p90: r.p90, talkOvers: r.talkOvers, silences: r.silences, minutes: r.minutes, passRate: r.passRate }),
      snapshot: json({ tester: r.tester, target: r.target, suite: r.suite, sheet: r.sheet, targetVersion: r.version }),
    }).execute();
    await tx.insertInto('run_sessions').values((['tester', 'target'] as const).map((side) => ({
      run_id: r.id, side, platform: AGENTS.find((a) => a.id === (side === 'tester' ? r.tester : r.target))!.platform, transport: 'websocket', joined: 'bridged',
      track_sid: `TR_${side === 'tester' ? 'A' : 'B'}${r.id.toUpperCase()}`, recording_key: finished ? `runs/${r.id}/${side}.opus` : null,
      started_at: iso(r.ts), ended_at: finished ? iso(r.ts + r.minutes * 60_000) : null, end_reason: finished ? 'completed' : r.status === 'error' ? 'error' : null,
    }))).execute();
    if (!finished || r.sheet !== 'h1') continue;
    const tt = turns(r.id);
    await tx.insertInto('turns').values(tt.map((x) => ({ run_id: r.id, n: x.n, case_key: x.case, side: x.side, start_ms: Math.round(x.start * 1000), end_ms: Math.round(x.end * 1000), latency_ms: x.latency, text: x.text, words: x.words, source: 'platform', flags: x.flags }))).execute();
    const keys = [...new Set(tt.map((x) => x.case))];
    await tx.insertInto('case_segments').values(keys.map((k) => {
      const ct = tt.filter((x) => x.case === k);
      return { run_id: r.id, case_key: k, start_ms: Math.round(ct[0].start * 1000), end_ms: Math.round(ct[ct.length - 1].end * 1000), boundary: CASE_RESULTS.find((c) => c.case === k)?.boundary ?? 'marker' };
    })).execute();
    const h = SHEETS.find((s) => s.id === r.sheet)!;
    await tx.insertInto('scores').values([
      ...CRITERIA.map((name, i) => ({ run_id: r.id, case_key: null, criterion_id: h.criteria[i]?.id ?? null, criterion_name: name, value: r.crit[i], level: String(r.crit[i] / 100), max_level: '1', confidence: h.criteria[i]?.kind === 'judged' ? '0.86' : null })),
      ...keys.map((k) => ({ run_id: r.id, case_key: k, criterion_id: 'k1', criterion_name: 'Expected outcome met', value: caseScore(r, r.suite, k), level: null, max_level: '2', confidence: '0.84' })),
    ]).execute();
  }

  for (const b of BATCHES) for (const t of b.targets) {
    const r = await tx.selectFrom('runs').select('id').where('target_id', '=', t).where('tester_id', '=', b.tester).where('batch_id', 'is', null).where('score', 'is not', null).orderBy('created_at', 'desc').executeTakeFirst()
      ?? await tx.selectFrom('runs').select('id').where('target_id', '=', t).where('batch_id', 'is', null).where('score', 'is not', null).orderBy('created_at', 'desc').executeTakeFirst();
    if (r) await tx.updateTable('runs').set({ batch_id: b.id }).where('id', '=', r.id).execute();
  }
  await tx.insertInto('alerts').values(ALERTS.map((a) => ({ id: a.id, target_id: a.target, run_id: ALL_RUNS.some((r) => r.id === a.run) ? a.run : null, severity: a.severity, title: a.title, detail: a.detail, metric: a.metric, before: a.before, after: a.after, since: a.since, state: a.state, created_at: iso(a.ts) }))).execute();
  await tx.insertInto('alert_rules').values([
    { name: 'Any criterion drops 15+ points against the 7-day average', condition: json({ metric: 'criterion', drop: 15 }), notify: ['slack', 'email'] },
    { name: 'Latency p50 rises 25% against the 7-day average', condition: json({ metric: 'p50', risePct: 25 }), notify: ['slack'] },
    { name: 'A Safety criterion scores below Pass', condition: json({ category: 'Safety', below: 'Pass' }), notify: ['slack', 'email', 'webhook'] },
    { name: 'Run fails to connect twice in a row', condition: json({ errorsInRow: 2 }), notify: ['email'], enabled: false },
  ]).execute();
  await tx.insertInto('api_keys').values(API_KEYS.map((k) => ({ id: k.id, name: k.name, prefix: k.prefix, hash: createHash('sha256').update(`sample-${k.id}`).digest('hex'), scope: k.scope }))).execute();
  await tx.insertInto('webhooks').values(WEBHOOKS.map((w) => ({ id: w.id, url: w.url, events: w.events, status: w.status }))).execute();
  await tx.insertInto('settings').values([
    { key: 'workspace', value: json({ name: 'Voice QA', publicUrl: process.env.PUBLIC_URL ?? 'http://127.0.0.1:3000', timezone: 'UTC' }) },
    { key: 'run_defaults', value: json({ maxMinutes: 20, graceSeconds: 10, concurrency: 8, silenceSeconds: 3, firstSpeaker: 'target', splitLongSuites: true, retrySessionStart: true }) },
    { key: 'retention', value: json({ recordingsDays: 30, dataDays: 365, format: 'opus' }) },
  ]).execute();
});

const counts = await Promise.all(TABLES.map(async (t) => [t, (await sql<{ n: string }>`select count(*)::text as n from ${sql.table(t)}`.execute(db)).rows[0].n] as const));
console.log(counts.filter(([, n]) => n !== '0').map(([t, n]) => `${t}=${n}`).join('  '));
await db.destroy();
