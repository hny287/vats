import { sql } from 'kysely';
import { db } from '@/lib/server/db';

const json = (v: unknown) => JSON.stringify(v);
const now = () => new Date().toISOString();

/** Queue a run with its inputs frozen (cases, criteria). Shared by the UI and the public API; callers check who is asking. */
export async function queueRun(input: { tester: string; target: string; suite: string; sheet: string; batchId?: string }): Promise<string> {
  const [t, g, s, h] = await Promise.all([
    db.selectFrom('agents').select(['id', 'role', 'reachable']).where('id', '=', String(input.tester ?? '')).executeTakeFirst(),
    db.selectFrom('agents').select(['id', 'role', 'reachable', 'version']).where('id', '=', String(input.target ?? '')).executeTakeFirst(),
    db.selectFrom('suites').select('id').where('id', '=', String(input.suite ?? '')).executeTakeFirst(),
    db.selectFrom('scoring_sheets').select('id').where('id', '=', String(input.sheet ?? '')).executeTakeFirst(),
  ]);
  if (t?.role !== 'tester') throw new Error('Pick a tester agent.');
  if (g?.role !== 'target') throw new Error('Pick a target agent.');
  if (!g.reachable) throw new Error('The target has not been fetched from its platform yet.');
  if (!s || !h) throw new Error('Pick a suite and a scoring sheet.');
  const [cases, crit] = await Promise.all([db.selectFrom('cases').selectAll().where('suite_id', '=', s.id).orderBy('position').execute(), db.selectFrom('criteria').selectAll().where('sheet_id', '=', h.id).orderBy('position').execute()]);
  const r = await db.insertInto('runs').values({ tester_id: t.id, target_id: g.id, suite_id: s.id, sheet_id: h.id, batch_id: input.batchId ?? null, target_version: g.version, status: 'queued', snapshot: json({ cases, criteria: crit, at: now() }) }).returning('id').executeTakeFirstOrThrow();
  await db.updateTable('runs').set({ room: sql`'run-' || id` }).where('id', '=', r.id).execute();
  return r.id;
}
