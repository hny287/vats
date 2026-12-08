import { db } from '@/lib/server/db';
import { apiKey } from '@/lib/server/api-auth';

export const dynamic = 'force-dynamic';

/** List sheets with their ids, for starting runs and batches (needs sheet:read). */
export async function GET(req: Request) {
  const auth = await apiKey(req, 'sheet', 'read');
  if (auth instanceof Response) return auth;
  return Response.json({ sheets: await db.selectFrom('scoring_sheets').select(['id', 'name', 'transcript', 'updated_at']).orderBy('name').execute() });
}
