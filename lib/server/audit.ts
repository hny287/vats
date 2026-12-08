import { headers } from 'next/headers';
import { db } from '@/lib/server/db';

/** One line in Settings → Audit log. Never throws: a failed audit write must not undo the change it describes. */
export async function audit(actor: { id: string | null; name: string }, action: string, target: string) {
  // No request (a script or background job): no address. headers() throws synchronously there, hence the try.
  let ip: string | null = null;
  try { ip = (await headers()).get('x-forwarded-for')?.split(',')[0]?.trim() ?? null; } catch { ip = null; }
  await db.insertInto('audit_log').values({ actor_id: actor.id, actor: actor.name.slice(0, 200), action: action.slice(0, 80), target: target.slice(0, 500), ip }).execute()
    .catch((e) => console.error('audit write failed', e));
}
