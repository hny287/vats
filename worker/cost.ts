import { sql } from 'kysely';
import { db } from '@/lib/server/db';
import { unseal } from '@/lib/server/vault';
import { platformAdapter } from '@/lib/adapters/platform';
import { priceFor, tokenCost } from '@/lib/pricing';
import { setting } from '@/lib/server/settings';

const creds = (sealed: unknown): Record<string, string> => Object.fromEntries(Object.entries((sealed ?? {}) as Record<string, string>).map(([k, v]) => [k, unseal(v) ?? '']));

export type CostBreakdown = {
  sides: { side: string; platform: string; usd: number | null; note?: string }[];
  judge: { usd: number | null; calls: number; inTok: number; outTok: number; model: string | null };
  summary?: number | null;
  total: number;
  /** true when every part had a price; false when a platform does not report one (the total then leaves it out). */
  complete: boolean;
};

/**
 * A run's cost: each platform's charge for its session (when the platform reports one) plus the judge's tokens at list
 * price. Saved as runs.cost (the known total) and metrics.cost (the breakdown). Platforms finalise cost shortly after a
 * call ends, so this retries for a short while.
 */
export async function recordCost(runId: string, { attempts = 6, waitMs = 10_000 } = {}): Promise<CostBreakdown | null> {
  const sessions = await db.selectFrom('run_sessions').innerJoin('runs', 'runs.id', 'run_sessions.run_id')
    .select(['run_sessions.side', 'run_sessions.platform', 'run_sessions.remote_session_id', 'runs.tester_id', 'runs.target_id']).where('run_id', '=', runId).execute();
  const sides: CostBreakdown['sides'] = [];
  const { prices } = await setting('cost');
  const run = await db.selectFrom('runs').select(['started_at', 'ended_at']).where('id', '=', runId).executeTakeFirst();
  const minutes = run?.started_at && run?.ended_at ? (new Date(run.ended_at).getTime() - new Date(run.started_at).getTime()) / 60_000 : null;
  for (const s of sessions) {
    // Your per-minute rate for this platform (Settings → Cost) wins over what the platform reports.
    const own = priceFor(s.platform, prices)?.perMin;
    if (own !== undefined && minutes !== null) { sides.push({ side: s.side, platform: s.platform, usd: Math.round(own * minutes * 10000) / 10000, note: `your rate: $${own}/min` }); continue; }
    const a = await db.selectFrom('agents').leftJoin('platform_connections as c', 'c.id', 'agents.connection_id').select(['c.credentials']).where('agents.id', '=', s.side === 'tester' ? s.tester_id : s.target_id).executeTakeFirst();
    const adapter = (() => { try { return platformAdapter(s.platform); } catch { return null; } })();
    if (!adapter?.callCost || !s.remote_session_id || !a?.credentials) { sides.push({ side: s.side, platform: s.platform, usd: null, note: `${s.platform} does not report a per-call price` }); continue; }
    let usd: number | null = null;
    for (let k = 0; k < attempts && usd === null; k++) {
      usd = await adapter.callCost(creds(a.credentials), s.remote_session_id).catch(() => null);
      if (usd === null && k < attempts - 1) await new Promise((r) => setTimeout(r, waitMs));
    }
    sides.push({ side: s.side, platform: s.platform, usd, ...(usd === null ? { note: 'price not available yet' } : {}) });
  }
  const calls = await db.selectFrom('run_events').select('payload').where('run_id', '=', runId).where('kind', '=', 'judge_call').execute();
  let inTok = 0, outTok = 0, model: string | null = null;
  for (const c of calls) {
    const p = c.payload as { inputTokens?: number | null; outputTokens?: number | null; model?: string };
    inTok += Number(p.inputTokens ?? 0); outTok += Number(p.outputTokens ?? 0); model ??= p.model ?? null;
  }
  const judgeUsd = calls.length ? (model ? tokenCost(model, inTok, outTok, prices) : null) : 0;
  // The run summary (lib/server/summary.ts) is one more model call; its tokens are priced the same way.
  const sum = ((await db.selectFrom('runs').select('metrics').where('id', '=', runId).executeTakeFirst())?.metrics as { summary?: { usd?: number | null } } | null)?.summary;
  const summaryUsd = sum ? sum.usd ?? null : 0;
  const parts = [...sides.map((s) => s.usd), judgeUsd, summaryUsd];
  const total = Math.round(parts.reduce<number>((a, b) => a + (b ?? 0), 0) * 10000) / 10000;
  const out: CostBreakdown = { sides, judge: { usd: judgeUsd, calls: calls.length, inTok, outTok, model }, summary: summaryUsd, total, complete: parts.every((p) => p !== null) };
  await db.updateTable('runs').set({ cost: String(total), metrics: sql`coalesce(metrics, '{}'::jsonb) || ${JSON.stringify({ cost: out })}::jsonb` }).where('id', '=', runId).execute();
  return out;
}
