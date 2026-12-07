import { briefMode } from '@/lib/target-brief';
import { db } from '@/lib/server/db';
import { apiKey, FINISHED, runView } from '@/lib/server/api-auth';
import { queueRun } from '@/lib/server/runs';

export const dynamic = 'force-dynamic';
export const maxDuration = 1800;

/** List runs, newest first. ?limit=1..100 (default 20), ?status=done|stopped|error|queued|live… */
export async function GET(req: Request) {
  const auth = await apiKey(req, 'run', 'read');
  if (auth instanceof Response) return auth;
  const u = new URL(req.url);
  const limit = Math.min(100, Math.max(1, Number(u.searchParams.get('limit')) || 20));
  let q = db.selectFrom('runs').select('id').orderBy('created_at', 'desc').limit(limit);
  const status = u.searchParams.get('status');
  if (status) q = q.where('status', '=', status);
  const ids = (await q.execute()).map((r) => r.id);
  return Response.json({ runs: await Promise.all(ids.map(runView)) });
}

/**
 * Start a run: { tester, target, suite, sheet, wait? }, each an id or the exact name.
 * wait: true holds the request until the run finishes (up to 30 minutes), so a CI step can gate on the score.
 */
export async function POST(req: Request) {
  const auth = await apiKey(req, 'run', 'create');
  if (auth instanceof Response) return auth;
  const body = (await req.json().catch(() => null)) as { tester?: string; target?: string; suite?: string; sheet?: string; wait?: boolean; brief?: string } | null;
  if (!body) return Response.json({ error: 'Send JSON: { "tester", "target", "suite", "sheet", "wait"?, "brief"?: "off" | "role" | "full" }' }, { status: 400 });
  // Each of tester/target/suite/sheet may be an id or the exact name shown in VATS.
  const pick = async (table: 'agents' | 'suites' | 'scoring_sheets', v?: string) => {
    if (!v) return '';
    const byId = await db.selectFrom(table).select('id').where('id', '=', v).executeTakeFirst();
    if (byId) return byId.id;
    const byName = await db.selectFrom(table).select('id').where('name', '=', v).execute();
    if (byName.length > 1) throw new Error(`More than one ${table === 'scoring_sheets' ? 'sheet' : table.replace(/s$/, '')} is called "${v}". Use its id.`);
    return byName[0]?.id ?? v;
  };
  let id: string;
  try { id = await queueRun({ tester: await pick('agents', body.tester), target: await pick('agents', body.target), suite: await pick('suites', body.suite), sheet: await pick('scoring_sheets', body.sheet), brief: briefMode(body.brief) }); }
  catch (e) { return Response.json({ error: (e as Error).message }, { status: 400 }); }
  if (body.wait) {
    const until = Date.now() + 30 * 60_000;
    while (Date.now() < until && !req.signal.aborted) {
      const s = await db.selectFrom('runs').select('status').where('id', '=', id).executeTakeFirst();
      if (s && FINISHED.includes(s.status)) break;
      await new Promise((r) => setTimeout(r, 3000));
    }
  }
  return Response.json(await runView(id), { status: 201 });
}
