'use server';

import { AccessToken } from 'livekit-server-sdk';
import { requirePermission } from '@/lib/server/auth';
import { audit } from '@/lib/server/audit';
import { db } from '@/lib/server/db';

/**
 * Talk to an agent from the browser (agent page → Talk). It uses real platform minutes like a run, so it needs
 * run:create. The worker (worker/talk.ts) puts the agent in a room; the browser joins it as the caller.
 */
type R<T> = { ok: true; data: T } | { ok: false; error: string };
const fail = (e: unknown) => ({ ok: false as const, error: (e as Error).message.slice(0, 300) });

export async function startTalk(agentId: string): Promise<R<string>> {
  try {
    const me = await requirePermission('run', 'create');
    const a = await db.selectFrom('agents').select(['id', 'name', 'reachable', 'connection_id']).where('id', '=', String(agentId)).executeTakeFirst();
    if (!a) throw new Error('Agent not found.');
    if (!a.connection_id) throw new Error('This agent has no platform connection to talk through.');
    const open = await db.selectFrom('talk_sessions').select('id').where('agent_id', '=', a.id).where('started_by', '=', me.id).where('status', 'in', ['queued', 'connecting', 'live']).executeTakeFirst();
    if (open) return { ok: true, data: open.id }; // already talking to it: rejoin
    const t = await db.insertInto('talk_sessions').values({ agent_id: a.id, started_by: me.id }).returning('id').executeTakeFirstOrThrow();
    await audit({ id: me.id, name: me.email }, 'run.create', `Started talking to “${a.name}”`);
    return { ok: true, data: t.id };
  } catch (e) { return fail(e); }
}

export type TalkView = { id: string; status: string; error: string | null; endReason: string | null; transcript: { who: 'agent' | 'you'; text: string; at: number }[]; cost: number | null; startedAt: string | null; endedAt: string | null };

export async function getTalk(id: string): Promise<R<TalkView>> {
  try {
    await requirePermission('run', 'read');
    const t = await db.selectFrom('talk_sessions').selectAll().where('id', '=', String(id)).executeTakeFirst();
    if (!t) throw new Error('Session not found.');
    return { ok: true, data: { id: t.id, status: t.status, error: t.error, endReason: t.end_reason, transcript: (t.transcript ?? []) as TalkView['transcript'], cost: t.cost === null ? null : Number(t.cost),
      startedAt: t.started_at ? new Date(t.started_at).toISOString() : null, endedAt: t.ended_at ? new Date(t.ended_at).toISOString() : null } };
  } catch (e) { return fail(e); }
}

/** A token to join the session's room as the caller: microphone in, the agent's voice out. Only for whoever started it. */
export async function talkToken(id: string): Promise<R<{ url: string; token: string }>> {
  try {
    const me = await requirePermission('run', 'create');
    const t = await db.selectFrom('talk_sessions').select(['room', 'status', 'started_by']).where('id', '=', String(id)).executeTakeFirst();
    if (!t || t.started_by !== me.id) throw new Error('Session not found.');
    if (t.status !== 'live') throw new Error('The agent is not in the room yet.');
    const { LIVEKIT_API_KEY: key, LIVEKIT_API_SECRET: secret, PUBLIC_URL } = process.env;
    if (!key || !secret || !PUBLIC_URL) throw new Error('LiveKit or PUBLIC_URL is not configured.');
    // "tester" is the identity the bridge forwards to the agent (worker/room.ts).
    const at = new AccessToken(key, secret, { identity: 'tester', name: me.name, ttl: '15m' });
    at.addGrant({ room: t.room, roomJoin: true, canPublish: true, canSubscribe: true, canPublishData: false });
    return { ok: true, data: { url: PUBLIC_URL.replace(/^http/, 'ws'), token: await at.toJwt() } };
  } catch (e) { return fail(e); }
}

export async function stopTalk(id: string): Promise<R<null>> {
  try {
    const me = await requirePermission('run', 'create');
    await db.updateTable('talk_sessions').set({ stop_requested_at: new Date().toISOString() }).where('id', '=', String(id)).where('started_by', '=', me.id).execute();
    // Not picked up yet: just end it.
    await db.updateTable('talk_sessions').set({ status: 'ended', end_reason: 'stopped', ended_at: new Date().toISOString() }).where('id', '=', String(id)).where('status', '=', 'queued').execute();
    return { ok: true, data: null };
  } catch (e) { return fail(e); }
}
