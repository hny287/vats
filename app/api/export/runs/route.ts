import { db } from '@/lib/server/db';
import { can, currentUser } from '@/lib/server/auth';

export const dynamic = 'force-dynamic';

const csvCell = (v: unknown) => {
  const s = v === null || v === undefined ? '' : String(v);
  // Quote when needed; a leading = + - @ is prefixed so spreadsheets don't run it as a formula.
  const safe = /^[=+\-@]/.test(s) ? `'${s}` : s;
  return /[",\n\r]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
};

/** Every run with its run-level scores. ?format=csv|json&days=N (default: all). Needs run:read. */
export async function GET(req: Request) {
  if (!can(await currentUser(), 'run', 'read')) return Response.json({ error: 'Not allowed.' }, { status: 403 });
  const url = new URL(req.url);
  const format = url.searchParams.get('format') === 'json' ? 'json' : 'csv';
  const days = Number(url.searchParams.get('days')) || 0;
  let q = db.selectFrom('runs')
    .leftJoin('agents as t', 't.id', 'runs.tester_id').leftJoin('agents as g', 'g.id', 'runs.target_id')
    .leftJoin('suites as s', 's.id', 'runs.suite_id').leftJoin('scoring_sheets as h', 'h.id', 'runs.sheet_id').leftJoin('batches as b', 'b.id', 'runs.batch_id')
    .select(['runs.id', 'runs.created_at', 'runs.started_at', 'runs.ended_at', 'runs.status', 'runs.score', 'runs.cost', 'runs.error', 't.name as tester', 'g.name as target', 's.name as suite', 'h.name as sheet', 'b.name as batch'])
    .orderBy('runs.created_at', 'desc');
  if (days > 0) q = q.where('runs.created_at', '>=', new Date(Date.now() - days * 86_400_000));
  const runs = await q.execute();
  const scores = runs.length ? await db.selectFrom('scores').select(['run_id', 'criterion_name', 'value']).where('run_id', 'in', runs.map((r) => r.id)).where('case_key', 'is', null).execute() : [];
  const criteria = [...new Set(scores.map((s) => s.criterion_name))].sort();
  const byRun = new Map<string, Record<string, string | null>>();
  for (const s of scores) byRun.set(s.run_id, { ...byRun.get(s.run_id), [s.criterion_name]: s.value === null ? null : String(s.value) });
  const stamp = new Date().toISOString().slice(0, 10);
  if (format === 'json') {
    return new Response(JSON.stringify({ exportedAt: new Date().toISOString(), runs: runs.map((r) => ({ ...r, scores: byRun.get(r.id) ?? {} })) }, null, 2), {
      headers: { 'content-type': 'application/json', 'content-disposition': `attachment; filename="vats-runs-${stamp}.json"` },
    });
  }
  const cols = ['id', 'created_at', 'started_at', 'ended_at', 'status', 'score', 'cost', 'tester', 'target', 'suite', 'sheet', 'batch', 'error'] as const;
  const lines = [[...cols, ...criteria].map(csvCell).join(','), ...runs.map((r) => [...cols.map((c) => r[c] instanceof Date ? (r[c] as Date).toISOString() : r[c]), ...criteria.map((c) => byRun.get(r.id)?.[c] ?? '')].map(csvCell).join(','))];
  return new Response(lines.join('\r\n'), { headers: { 'content-type': 'text/csv; charset=utf-8', 'content-disposition': `attachment; filename="vats-runs-${stamp}.csv"` } });
}
