import { db } from '@/lib/server/db';
import { apiKey } from '@/lib/server/api-auth';

export const dynamic = 'force-dynamic';

/** List agents with their ids, for starting runs and batches (needs agent:read). */
export async function GET(req: Request) {
  const auth = await apiKey(req, 'agent', 'read');
  if (auth instanceof Response) return auth;
  return Response.json({ agents: await db.selectFrom('agents').select(['id', 'name', 'role', 'platform', 'version', 'reachable']).orderBy('name').execute() });
}
