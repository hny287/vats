import { sql } from 'kysely';
import { db } from '@/lib/server/db';
import { unseal } from '@/lib/server/vault';
import { platformAdapter } from '@/lib/adapters/platform';
import type { PlatformTimings } from '@/lib/adapters/platform/types';

const creds = (sealed: unknown): Record<string, string> => Object.fromEntries(Object.entries((sealed ?? {}) as Record<string, string>).map(([k, v]) => [k, unseal(v) ?? '']));

/**
 * Each side's own timing as its platform reports it (Vapi today), saved as runs.metrics.platformTimings, to show beside
 * VATS's measurements. Platforms finalise it shortly after the call ends, so this retries for a short while.
 */
export async function recordPlatformTimings(runId: string, { attempts = 6, waitMs = 10_000 } = {}) {
  const sessions = await db.selectFrom('run_sessions').innerJoin('runs', 'runs.id', 'run_sessions.run_id')
    .select(['run_sessions.side', 'run_sessions.platform', 'run_sessions.remote_session_id', 'runs.tester_id', 'runs.target_id']).where('run_id', '=', runId).execute();
  const out: Record<string, PlatformTimings & { platform: string }> = {};
  for (const s of sessions) {
    const adapter = (() => { try { return platformAdapter(s.platform); } catch { return null; } })();
    if (!adapter?.timings || !s.remote_session_id) continue;
    const a = await db.selectFrom('agents').leftJoin('platform_connections as c', 'c.id', 'agents.connection_id').select(['c.credentials']).where('agents.id', '=', s.side === 'tester' ? s.tester_id : s.target_id).executeTakeFirst();
    if (!a?.credentials) continue;
    let t: PlatformTimings | null = null;
    for (let k = 0; k < attempts && !t; k++) {
      t = await adapter.timings(creds(a.credentials), s.remote_session_id).catch(() => null);
      if (!t && k < attempts - 1) await new Promise((r) => setTimeout(r, waitMs));
    }
    if (t) out[s.side] = { ...t, platform: s.platform };
  }
  if (!Object.keys(out).length) return null;
  await db.updateTable('runs').set({ metrics: sql`coalesce(metrics, '{}'::jsonb) || ${JSON.stringify({ platformTimings: out })}::jsonb` }).where('id', '=', runId).execute();
  return out;
}
