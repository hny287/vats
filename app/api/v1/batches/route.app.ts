import { briefMode } from '@/lib/target-brief';
import { db } from '@/lib/server/db';
import { apiKey, batchView as view } from '@/lib/server/api-auth';
import { queueBatch } from '@/lib/server/runs';

export const dynamic = 'force-dynamic';


/** List batches, newest first (needs batch:read). ?limit=1..100 */
export async function GET(req: Request) {
  const auth = await apiKey(req, 'batch', 'read');
  if (auth instanceof Response) return auth;
  const limit = Math.min(100, Math.max(1, Number(new URL(req.url).searchParams.get('limit')) || 20));
  const ids = (await db.selectFrom('batches').select('id').orderBy('created_at', 'desc').limit(limit).execute()).map((b) => b.id);
  return Response.json({ batches: await Promise.all(ids.map(view)) });
}

/** Start a batch (needs batch:create): { name, tester, suite, sheet, targets: [ids], repeat?, concurrency? }. */
export async function POST(req: Request) {
  const auth = await apiKey(req, 'batch', 'create');
  if (auth instanceof Response) return auth;
  const b = (await req.json().catch(() => null)) as { brief?: string; name?: string; tester?: string; suite?: string; sheet?: string; targets?: string[]; repeat?: number; concurrency?: number } | null;
  if (!b) return Response.json({ error: 'Send JSON: { "name", "tester", "suite", "sheet", "targets": [], "repeat"?, "concurrency"? }' }, { status: 400 });
  try {
    const r = await queueBatch({ name: b.name ?? '', tester: b.tester ?? '', suite: b.suite ?? '', sheet: b.sheet ?? '', targets: b.targets ?? [], repeat: b.repeat ?? 1, concurrency: b.concurrency ?? 2, brief: briefMode(b.brief) });
    return Response.json(await view(r.id), { status: 201 });
  } catch (e) { return Response.json({ error: (e as Error).message }, { status: 400 }); }
}
