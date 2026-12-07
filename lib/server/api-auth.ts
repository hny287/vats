import { db } from '@/lib/server/db';
import type { Resource } from '@/lib/permissions';

/**
 * Public API auth: a Better Auth API key in "Authorization: Bearer <key>" (or x-api-key), checked for the exact
 * permission the endpoint needs (resource:action, lib/permissions.ts). Returns a Response to send back when the key is
 * missing, wrong, expired, rate limited or lacks the permission.
 */
export async function apiKey(req: Request, resource: Resource, action: string): Promise<{ keyId: string; userId: string } | Response> {
  const raw = req.headers.get('authorization')?.match(/^Bearer\s+(\S+)$/i)?.[1] ?? req.headers.get('x-api-key');
  if (!raw) return Response.json({ error: 'Send your API key as "Authorization: Bearer <key>". Create one in Settings → API keys.' }, { status: 401 });
  const { auth } = await import('@/lib/server/better-auth');
  const r = await auth.api.verifyApiKey({ body: { key: raw, permissions: { [resource]: [action] } } }) as { valid: boolean; error?: { code?: string; message?: string } | null; key?: { id: string; referenceId?: string; userId?: string } | null };
  if (r.valid && r.key) {
    const userId = String(r.key.referenceId ?? r.key.userId ?? '');
    // A key works only while the person who made it is still here and enabled.
    const owner = await db.selectFrom('users').select('disabled').where('id', '=', userId).executeTakeFirst();
    if (!owner || owner.disabled) return Response.json({ error: 'This key belongs to someone who was removed or disabled.' }, { status: 401 });
    return { keyId: r.key.id, userId };
  }
  const code = r.error?.code ?? '';
  // Better Auth reports a missing permission as KEY_NOT_FOUND; check the key alone to tell the two apart.
  if (code === 'KEY_NOT_FOUND' && ((await auth.api.verifyApiKey({ body: { key: raw } })) as { valid: boolean }).valid) return Response.json({ error: `This key lacks "${resource}: ${action}". Give it that permission in Settings → API keys.` }, { status: 403 });
  if (/RATE|LIMIT|USAGE_EXCEEDED/i.test(code)) return Response.json({ error: 'Rate limit for this key reached. Try again later.' }, { status: 429 });
  if (/EXPIRED/i.test(code)) return Response.json({ error: 'This API key has expired.' }, { status: 401 });
  return Response.json({ error: 'Unknown, revoked or disabled API key.' }, { status: 401 });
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

/** One batch with its runs, as the API returns it. */
export const batchView = async (id: string) => {
  const b = await db.selectFrom('batches').selectAll().where('id', '=', id).executeTakeFirst();
  if (!b) return null;
  const runs = await db.selectFrom('runs').select(['id', 'status', 'score', 'target_id']).where('batch_id', '=', id).orderBy('created_at').execute();
  return { id: b.id, name: b.name, tester: b.tester_id, suite: b.suite_id, sheet: b.sheet_id, repeat: b.repeat, concurrency: b.concurrency, createdAt: b.created_at, runs: runs.map((r) => ({ id: r.id, status: r.status, score: r.score, target: r.target_id })) };
};
