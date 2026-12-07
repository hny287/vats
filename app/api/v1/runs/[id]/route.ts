import { apiKey, runView } from '@/lib/server/api-auth';

export const dynamic = 'force-dynamic';

export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const auth = await apiKey(req, 'run', 'read');
  if (auth instanceof Response) return auth;
  const r = await runView((await params).id);
  return r ? Response.json(r) : Response.json({ error: 'No such run.' }, { status: 404 });
}
