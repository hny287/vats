import { sql } from 'kysely';
import { db } from '@/lib/server/db';
import { setting, workspaceTz } from '@/lib/server/settings';
import { clampInt, MAX_AT_ONCE, MAX_MINUTES, MAX_REPEAT } from '@/lib/call-plan';
import { briefMode, targetBrief, type BriefMode } from '@/lib/target-brief';

const json = (v: unknown) => JSON.stringify(v);
const now = () => new Date().toISOString();

/** Queue a run with its inputs frozen (cases, criteria). Shared by the UI and the public API; callers check who is asking. */
/** Start of this calendar month in the workspace time zone, as an instant. */
export async function monthStart(now = new Date()) {
  const { tzOffset } = await import('@/lib/schedule');
  const tz = await workspaceTz();
  const wall = new Date(now.getTime() + tzOffset(tz, now));
  const first = new Date(Date.UTC(wall.getUTCFullYear(), wall.getUTCMonth(), 1));
  return new Date(first.getTime() - tzOffset(tz, first));
}

/** What runs started this month have cost so far (USD, the known part). */
export async function monthSpend() {
  const r = await db.selectFrom('runs').select((e) => e.fn.sum<string>('cost').as('usd')).where('created_at', '>=', await monthStart()).executeTakeFirst();
  return Number(r?.usd ?? 0);
}

/** Settings → Cost → monthly cap: refuse new runs once this month's spend has reached it. */
async function checkCap() {
  const { monthlyCapUsd } = await setting('cost');
  if (monthlyCapUsd > 0) {
    const spent = await monthSpend();
    if (spent >= monthlyCapUsd) throw new Error(`This month's spend ($${spent.toFixed(2)}) has reached the $${monthlyCapUsd} cap set in Settings → Cost. New runs start again next month or when the cap is raised.`);
  }
}

export async function queueRun(input: { tester: string; target: string; suite: string; sheet: string; batchId?: string; brief?: BriefMode;
  /** Longest call in minutes; unset = Settings → Run defaults. */ maxMinutes?: number;
  /** Test only this case (one call per case). */ caseKey?: string;
  /** Phone-line audio for the sides on a platform that supports it. */ phoneLine?: boolean }): Promise<string> {
  if (!input.batchId) await checkCap(); // a batch checks once, before any of its runs
  const [t, g, s, h] = await Promise.all([
    db.selectFrom('agents').select(['id', 'role', 'reachable']).where('id', '=', String(input.tester ?? '')).executeTakeFirst(),
    db.selectFrom('agents').select(['id', 'role', 'reachable', 'version', 'name', 'platform', 'config']).where('id', '=', String(input.target ?? '')).executeTakeFirst(),
    db.selectFrom('suites').select('id').where('id', '=', String(input.suite ?? '')).executeTakeFirst(),
    db.selectFrom('scoring_sheets').select('id').where('id', '=', String(input.sheet ?? '')).executeTakeFirst(),
  ]);
  if (t?.role !== 'tester') throw new Error('Pick a tester agent.');
  if (g?.role !== 'target') throw new Error('Pick a target agent.');
  if (!g.reachable) throw new Error('The target has not been fetched from its platform yet.');
  if (!s || !h) throw new Error('Pick a suite and a scoring sheet.');
  const [allCases, crit] = await Promise.all([db.selectFrom('cases').selectAll().where('suite_id', '=', s.id).orderBy('position').execute(), db.selectFrom('criteria').selectAll().where('sheet_id', '=', h.id).orderBy('position').execute()]);
  const split = input.caseKey !== undefined, cases = split ? allCases.filter((c) => c.key === input.caseKey) : allCases;
  if (split && !cases.length) throw new Error(`Case ${input.caseKey} is no longer in the suite.`);
  const maxMinutes = input.maxMinutes === undefined ? undefined : clampInt(input.maxMinutes, 1, MAX_MINUTES, 20);
  const r = await db.insertInto('runs').values({ tester_id: t.id, target_id: g.id, suite_id: s.id, sheet_id: h.id, batch_id: input.batchId ?? null, target_version: g.version, status: 'queued', snapshot: json({ cases, criteria: crit, at: now(), ...(split ? { split: true } : {}), ...(maxMinutes ? { maxMinutes } : {}), ...(input.phoneLine === true ? { phoneLine: true } : {}), brief: briefMode(input.brief), targetBrief: targetBrief(briefMode(input.brief), { name: g.name, platform: g.platform, config: (g.config ?? {}) as Record<string, unknown> })}) }).returning('id').executeTakeFirstOrThrow();
  await db.updateTable('runs').set({ room: sql`'run-' || id` }).where('id', '=', r.id).execute();
  return r.id;
}

/** A batch: one tester, suite and sheet against several targets, each pair `repeat` times, `concurrency` at once. `perCase`: a call for every case. */
export async function queueBatch(input: { name: string; tester: string; suite: string; sheet: string; targets: string[]; repeat: number; concurrency: number; brief?: BriefMode; perCase?: boolean; maxMinutes?: number; phoneLine?: boolean }) {
  const targets = (Array.isArray(input.targets) ? input.targets : []).map(String).filter(Boolean).slice(0, 20);
  if (!targets.length) throw new Error('Pick at least one target.');
  await checkCap();
  const name = String(input.name ?? '').trim().slice(0, 200);
  if (!name) throw new Error('Give the batch a name.');
  const repeat = clampInt(input.repeat, 1, MAX_REPEAT, 1), concurrency = clampInt(input.concurrency, 1, MAX_AT_ONCE, 1);
  const keys: (string | undefined)[] = input.perCase === true ? (await db.selectFrom('cases').select('key').where('suite_id', '=', String(input.suite)).orderBy('position').execute()).map((c) => c.key) : [undefined];
  if (!keys.length) throw new Error('This suite has no cases yet.');
  const b = await db.insertInto('batches').values({ name, tester_id: String(input.tester), suite_id: String(input.suite), sheet_id: String(input.sheet), repeat, concurrency }).returning('id').executeTakeFirstOrThrow();
  const ids: string[] = [];
  for (const target of targets) for (let i = 0; i < repeat; i++) for (const caseKey of keys) ids.push(await queueRun({ tester: input.tester, target, suite: input.suite, sheet: input.sheet, batchId: b.id, brief: input.brief, maxMinutes: input.maxMinutes, caseKey, phoneLine: input.phoneLine }));
  return { id: b.id, runs: ids.length };
}
