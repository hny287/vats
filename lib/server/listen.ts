'use server';

import { AccessToken } from 'livekit-server-sdk';
import { requirePermission } from '@/lib/server/auth';
import { db } from '@/lib/server/db';

/** A hidden, listen-only token for one live run's room. */
export async function listenToken(runId: string): Promise<{ ok: true; url: string; token: string } | { ok: false; error: string }> {
  try {
    const user = await requirePermission('run', 'listen');
    const run = await db.selectFrom('runs').select(['id', 'room', 'status']).where('id', '=', String(runId)).executeTakeFirst();
    if (!run) throw new Error('Run not found.');
    if (!['connecting', 'live'].includes(run.status)) throw new Error('This run is not live. Recordings are in the report once it ends.');
    const { LIVEKIT_API_KEY: key, LIVEKIT_API_SECRET: secret, PUBLIC_URL } = process.env;
    if (!key || !secret || !PUBLIC_URL) throw new Error('LiveKit or PUBLIC_URL is not configured.');
    const t = new AccessToken(key, secret, { identity: `listener-${user.id}-${Date.now().toString(36)}`, name: user.name, ttl: '1h' });
    t.addGrant({ room: run.room ?? `run-${run.id}`, roomJoin: true, canSubscribe: true, canPublish: false, canPublishData: false, hidden: true });
    return { ok: true, url: PUBLIC_URL.replace(/^http/, 'ws'), token: await t.toJwt() };
  } catch (e) {
    return { ok: false, error: (e as Error).message.slice(0, 300) };
  }
}
