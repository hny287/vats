import { db } from '@/lib/server/db';
import { apiKey, runView } from '@/lib/server/api-auth';

export const dynamic = 'force-dynamic';

/** Stop a run in progress (needs run:stop). What was recorded is still scored. */
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const auth = await apiKey(req, 'run', 'stop');
  if (auth instanceof Response) return auth;
  const id = (await params).id;
  const r = await db.selectFrom('runs').select('status').where('id', '=', id).executeTakeFirst();
  if (!r) return Response.json({ error: 'No such run.' }, { status: 404 });
  if (r.status === 'queued') await db.updateTable('runs').set({ status: 'stopped', ended_at: new Date().toISOString() }).where('id', '=', id).execute();
  else if (['preparing', 'connecting', 'live', 'collecting', 'scoring'].includes(r.status)) await db.updateTable('runs').set({ stop_requested_at: new Date().toISOString() }).where('id', '=', id).execute();
  else return Response.json({ error: `The run is already ${r.status}.` }, { status: 409 });
  return Response.json(await runView(id), { status: 202 });
}
