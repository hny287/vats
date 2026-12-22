import { AccessToken, RoomServiceClient } from 'livekit-server-sdk';
import { AudioFrame, AudioSource, AudioStream, LocalAudioTrack, Room, RoomEvent, TrackKind, TrackPublishOptions, TrackSource, type RemoteParticipant, type RemoteTrack } from '@livekit/rtc-node';
import { FRAME, RATE } from '@/lib/engine/audio';
import type { Session } from '@/lib/adapters/platform/types';

// patches/@livekit__rtc-node turns off the native library's log capture: captured, two calls connecting together push
// ~50,000 debug events a second through this thread and die ("handle not found"). It logs to stderr instead: errors
// only, without WebRTC's harmless codec warnings on every connect.
process.env.RUST_LOG ??= 'error,libwebrtc=off';

const env = () => {
  const url = process.env.LIVEKIT_URL, key = process.env.LIVEKIT_API_KEY, secret = process.env.LIVEKIT_API_SECRET;
  if (!url || !key || !secret) throw new Error('LIVEKIT_URL, LIVEKIT_API_KEY and LIVEKIT_API_SECRET must be set.');
  return { url, key, secret };
};
/** Reads every frame of a track; AudioStream is a ReadableStream whose types do not declare async iteration. */
async function eachFrame(t: RemoteTrack, cb: (f: AudioFrame) => void) {
  const reader = (new AudioStream(t, RATE, 1) as unknown as ReadableStream<AudioFrame>).getReader();
  for (;;) { const { value, done } = await reader.read(); if (done) return; cb(value); }
}
const svc = () => { const e = env(); return new RoomServiceClient(e.url.replace(/^ws/, 'http'), e.key, e.secret); };

export async function createRoom(name: string, maxMinutes: number) {
  await svc().createRoom({ name, emptyTimeout: 60, departureTimeout: 20, maxParticipants: 10, metadata: JSON.stringify({ maxMinutes }) });
}
/** Rooms open on the LiveKit server right now (ours, and any left behind). */
export async function roomCount() { return (await svc().listRooms()).length; }
export async function deleteRoom(name: string) { try { await svc().deleteRoom(name); } catch { /* already gone */ } }

async function token(room: string, identity: string, publish: boolean) {
  const e = env();
  const t = new AccessToken(e.key, e.secret, { identity, ttl: '2h' });
  t.addGrant({ room, roomJoin: true, canPublish: publish, canSubscribe: true });
  return t.toJwt();
}

/**
 * Publishes one side's audio into a joined room. A short send queue (100 ms, not LiveKit's 1 s default) and a capped
 * backlog: a platform sending speech faster than real time otherwise queued up to a second, and every later word
 * reached the room that much late (measured: 0.43–0.85 s after a 2 s burst, under 0.1 s with this).
 */
async function publisher(room: Room, identity: string) {
  const source = new AudioSource(RATE, 1, 100);
  await room.localParticipant!.publishTrack(LocalAudioTrack.createAudioTrack(identity, source), new TrackPublishOptions({ source: TrackSource.SOURCE_MICROPHONE }));
  let chain = Promise.resolve(), pending = 0;
  return {
    // captureFrame is async; chain it so frames keep their order. Past ~0.5 s of backlog, new frames are dropped.
    push(f: Int16Array) {
      if (pending > 25) return;
      pending++;
      chain = chain.then(() => source.captureFrame(new AudioFrame(f, RATE, 1, FRAME))).catch(() => {}).finally(() => { pending--; });
    },
  };
}

/**
 * Publishes a side's audio into the room for listening only (the direct path: the agents hear each other through
 * VATS, and the room carries a copy for Listen live).
 */
export async function publishCopy(roomName: string, identity: 'tester' | 'target') {
  const room = new Room();
  await room.connect(env().url, await token(roomName, identity, true), { autoSubscribe: false, dynacast: false });
  const pub = await publisher(room, identity);
  return { push: pub.push, close: async () => { await room.disconnect(); } };
}

/** Puts a platform session into the room as participant `identity`, carrying audio both ways. */
export async function bridge(roomName: string, identity: 'tester' | 'target', session: Session) {
  const room = new Room();
  await room.connect(env().url, await token(roomName, identity, true), { autoSubscribe: true, dynacast: false });
  const pub = await publisher(room, identity);
  // Platform → room.
  session.onAudio(pub.push);
  // Room → platform: only the other agent, never the observer.
  const other = identity === 'tester' ? 'target' : 'tester';
  room.on(RoomEvent.TrackSubscribed, async (t: RemoteTrack, _p: unknown, p: RemoteParticipant) => {
    if (t.kind !== TrackKind.KIND_AUDIO || p.identity !== other) return;
    await eachFrame(t, (f) => session.send(f.data));
  });
  return { close: async () => { await room.disconnect(); } };
}

/** The silent listener: hands every frame from the tester and target tracks to `onFrame`, stamped on the room clock. */
export async function observe(roomName: string, t0: number, onFrame: (side: 'tester' | 'target', frame: Int16Array, atMs: number, trackSid: string) => void) {
  const room = new Room();
  await room.connect(env().url, await token(roomName, 'observer', false), { autoSubscribe: true, dynacast: false });
  room.on(RoomEvent.TrackSubscribed, async (t: RemoteTrack, _p: unknown, p: RemoteParticipant) => {
    if (t.kind !== TrackKind.KIND_AUDIO || (p.identity !== 'tester' && p.identity !== 'target')) return;
    const side = p.identity;
    await eachFrame(t, (f) => onFrame(side, f.data, Date.now() - t0 - (f.data.length / RATE) * 1000, t.sid ?? ''));
  });
  return { close: async () => { await room.disconnect(); } };
}
