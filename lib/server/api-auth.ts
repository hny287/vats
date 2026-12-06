import { createHash } from 'node:crypto';
import { db } from '@/lib/server/db';

/**
 * Public API auth: "Authorization: Bearer vats_live_…". Keys are stored as SHA-256 hashes.
 * runs:write can also read. Returns a Response to send back when the key is missing, wrong, revoked or lacks the scope.
 */
export async function apiKey(req: Request, need: 'runs:read' | 'runs:write'): Promise<{ keyId: string } | Response> {
  const raw = req.headers.get('authorization')?.match(/^Bearer\s+(\S+)$/i)?.[1];
  if (!raw) return Response.json({ error: 'Send your API key as "Authorization: Bearer <key>". Create one in Settings → API keys.' }, { status: 401 });
  const k = await db.selectFrom('api_keys').select(['id', 'scope', 'revoked_at']).where('hash', '=', createHash('sha256').update(raw).digest('hex')).executeTakeFirst();
  if (!k || k.revoked_at) return Response.json({ error: 'Unknown or revoked API key.' }, { status: 401 });
  if (need === 'runs:write' && k.scope !== 'runs:write') return Response.json({ error: 'This key can only read. Use a runs:write key to start runs.' }, { status: 403 });
  await db.updateTable('api_keys').set({ last_used_at: new Date().toISOString() }).where('id', '=', k.id).execute();
  return { keyId: k.id };
}

/** One run as the API returns it. */
export async function runView(id: string) {
  const r = await db.selectFrom('runs').selectAll().where('id', '=', id).executeTakeFirst();
  if (!r) return null;
  const scores = await db.selectFrom('scores').select(['case_key', 'criterion_name', 'value', 'level', 'max_level', 'reasoning']).where('run_id', '=', id).where('scored', '=', true).execute();
  const m = (r.metrics ?? {}) as Record<string, unknown>;
  return {
    id: r.id, status: r.status, score: r.score, error: r.error,
    tester: r.tester_id, target: r.target_id, targetVersion: r.target_version, suite: r.suite_id, sheet: r.sheet_id, batch: r.batch_id,
    createdAt: r.created_at, startedAt: r.started_at, endedAt: r.ended_at,
    metrics: { latencyP50Ms: m.p50 ?? null, latencyP90Ms: m.p90 ?? null, talkOvers: m.talkOvers ?? null, silences: m.silences ?? null, minutes: m.minutes ?? null, passRate: m.passRate ?? null, endReason: m.endReason ?? null },
    criteria: scores.filter((s) => s.case_key === null).map((s) => ({ name: s.criterion_name, score: s.value })),
    cases: Object.entries((m.perCase ?? {}) as Record<string, number | null>).map(([key, score]) => ({ key, score })),
    report: `${(process.env.PUBLIC_URL ?? '').replace(/\/$/, '')}/runs/${r.id}`,
  };
}
export const FINISHED = ['done', 'stopped', 'error'];
