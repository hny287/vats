import { apiKey, batchView } from '@/lib/server/api-auth';

export const dynamic = 'force-dynamic';

/** One batch with its runs (needs batch:read). */
export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const auth = await apiKey(req, 'batch', 'read');
  if (auth instanceof Response) return auth;
  const b = await batchView((await params).id);
  return b ? Response.json(b) : Response.json({ error: 'No such batch.' }, { status: 404 });
}
