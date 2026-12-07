import { apiKey } from '@/lib/server/api-auth';
import { listSchedules } from '@/lib/server/repo';

export const dynamic = 'force-dynamic';

/** Schedules and when they next run (needs schedule:read). */
export async function GET(req: Request) {
  const auth = await apiKey(req, 'schedule', 'read');
  if (auth instanceof Response) return auth;
  return Response.json({ schedules: await listSchedules() });
}
