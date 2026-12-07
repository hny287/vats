import { RoomServiceClient } from 'livekit-server-sdk';
import { can, currentUser } from '@/lib/server/auth';

export const dynamic = 'force-dynamic';

export async function GET() {
  if (!can(await currentUser(), 'run', 'read')) return Response.json({ error: 'Not signed in.' }, { status: 401 });
  const url = process.env.LIVEKIT_URL, key = process.env.LIVEKIT_API_KEY, secret = process.env.LIVEKIT_API_SECRET;
  if (!url || !key || !secret) return Response.json({ up: false, error: 'LiveKit is not configured.', rooms: [] });
  const svc = new RoomServiceClient(url.replace(/^ws/, 'http'), key, secret);
  const t0 = Date.now();
  try {
    const rooms = await svc.listRooms();
    const ms = Date.now() - t0;
    const detail = await Promise.all(rooms.map(async (r) => ({
      name: r.name, createdAt: Number(r.creationTime) * 1000, participants: (await svc.listParticipants(r.name)).map((p) => ({
        identity: p.identity, joinedAt: Number(p.joinedAt) * 1000, tracks: p.tracks.map((t) => ({ sid: t.sid, muted: t.muted, type: t.type, source: t.source })),
      })),
    })));
    return Response.json({ up: true, url, ms, rooms: detail });
  } catch (e) {
    return Response.json({ up: false, url, error: (e as Error).message, rooms: [] });
  }
}
