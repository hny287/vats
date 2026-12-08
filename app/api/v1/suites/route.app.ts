import { db } from '@/lib/server/db';
import { apiKey } from '@/lib/server/api-auth';

export const dynamic = 'force-dynamic';

/** List suites with their ids, for starting runs and batches (needs suite:read). */
export async function GET(req: Request) {
  const auth = await apiKey(req, 'suite', 'read');
  if (auth instanceof Response) return auth;
  return Response.json({ suites: await db.selectFrom('suites').select(['id', 'name', 'description', 'updated_at']).orderBy('name').execute() });
}
