import { db } from '@/lib/server/db';
import { apiKey } from '@/lib/server/api-auth';

export const dynamic = 'force-dynamic';

/** Score a finished run again with a reason the judge reads (needs run:rescore). Body: { "reason": "…" }. */
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const auth = await apiKey(req, 'run', 'rescore');
  if (auth instanceof Response) return auth;
  const id = (await params).id;
  const reason = String(((await req.json().catch(() => ({}))) as { reason?: string }).reason ?? '').trim().slice(0, 2000);
  if (reason.length < 10) return Response.json({ error: 'Send { "reason": "…" } (10+ characters): the judge reads it.' }, { status: 400 });
  const r = await db.selectFrom('runs').select(['status', 'started_at']).where('id', '=', id).executeTakeFirst();
  if (!r) return Response.json({ error: 'No such run.' }, { status: 404 });
  if (!['done', 'stopped', 'error'].includes(r.status) || !r.started_at) return Response.json({ error: 'Only finished runs that started can be rescored.' }, { status: 409 });
  if (await db.selectFrom('run_rescores').select('id').where('run_id', '=', id).where('status', 'in', ['queued', 'running']).executeTakeFirst()) return Response.json({ error: 'A rescore of this run is already in progress.' }, { status: 409 });
  const q = await db.insertInto('run_rescores').values({ run_id: id, reason: `[API] ${reason}`, requested_by: auth.userId || null }).returning('id').executeTakeFirstOrThrow();
  return Response.json({ rescore: q.id, run: id, status: 'queued' }, { status: 202 });
}
