import { db } from '@/lib/server/db';
import { PlatformError } from '@/lib/adapters/platform/types';

/** Runs one platform API operation and records how long it took and whether it worked. */
export async function logged<T>(ctx: { connectionId: string | null; platform: string; op: string; runId?: string }, fn: () => Promise<T>): Promise<T> {
  const t0 = Date.now();
  const write = (ok: boolean, e?: unknown) => db.insertInto('api_calls').values({
    connection_id: ctx.connectionId, platform: ctx.platform, op: ctx.op, run_id: ctx.runId ?? null, ok, ms: Date.now() - t0,
    status: e instanceof PlatformError ? e.status : ok ? 200 : null, error: e ? String((e as Error).message ?? e).slice(0, 300) : null,
  }).execute().catch(() => {});
  try { const r = await fn(); await write(true); return r; }
  catch (e) { await write(false, e); throw e; }
}
