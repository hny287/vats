import { AccessToken, AgentDispatchClient, RoomServiceClient } from 'livekit-server-sdk';
import type { Creds, PlatformAdapter, RemoteAgent, Session } from './types';
import { FRAME, RATE } from '@/lib/engine/audio';

// LiveKit Agents: the agent under test runs on the customer's LiveKit (Cloud or self-hosted) as a named agent.
// A session = a fresh room on THEIR server, their agent dispatched into it, and us joining as the caller.
// No telephony. Transcript: LiveKit Agents publish final transcription segments as text streams on "lk.transcription";
// we keep those live (agent and caller). Agents without transcription publishing need "Our STT" on the sheet.
const http = (url: string) => url.replace(/^ws/, 'http');
const names = (c: Creds) => (c.agents ?? '').split(',').map((s) => s.trim()).filter(Boolean);
const toAgent = (name: string): RemoteAgent => ({ remoteId: name, name, config: { agentName: name, dispatch: 'explicit' } });

export const livekit: PlatformAdapter = {
  id: 'livekit',
  label: 'LiveKit',
  canHostTester: false,
  async test(c) {
    try {
      if (!c.url || !c.apiKey || !c.apiSecret) throw new Error('Server URL, API key and API secret are required.');
      const rooms = await new RoomServiceClient(http(c.url), c.apiKey, c.apiSecret).listRooms();
      const n = names(c).length;
      return { ok: true, detail: `Connected. ${rooms.length} room${rooms.length === 1 ? '' : 's'} open; ${n ? `${n} agent name${n === 1 ? '' : 's'} configured` : 'add the agent names you deploy, comma separated'}.` };
    } catch (e) { return { ok: false, detail: (e as Error).message }; }
  },
  // LiveKit has no API that lists deployed agents, so the connection names them.
  async listAgents(c) { return names(c).map(toAgent); },
  async getAgent(c, id) {
    if (!names(c).includes(id)) throw new Error(`"${id}" is not in this connection's agent names.`);
    return toAgent(id);
  },
  async openSession(c, i) {
    const { AudioFrame, AudioSource, AudioStream, LocalAudioTrack, Room, RoomEvent, TrackKind, TrackPublishOptions, TrackSource } = await import('@livekit/rtc-node');
    const roomName = `vats-${i.runId}-${i.role}`;
    const svc = new RoomServiceClient(http(c.url), c.apiKey, c.apiSecret);
    await svc.createRoom({ name: roomName, emptyTimeout: 60, departureTimeout: 20 });
    const dispatch = await new AgentDispatchClient(http(c.url), c.apiKey, c.apiSecret).createDispatch(roomName, i.agent.remoteId, { metadata: JSON.stringify({ vats_run_id: i.runId, role: i.role, briefing: i.briefing ?? null }) });
    const t = new AccessToken(c.apiKey, c.apiSecret, { identity: 'vats-caller', name: 'VATS caller', ttl: '2h' });
    t.addGrant({ room: roomName, roomJoin: true, canPublish: true, canSubscribe: true });
    const room = new Room();
    await room.connect(c.url, await t.toJwt(), { autoSubscribe: true, dynacast: false });
    const source = new AudioSource(RATE, 1);
    await room.localParticipant!.publishTrack(LocalAudioTrack.createAudioTrack('caller', source), new TrackPublishOptions({ source: TrackSource.SOURCE_MICROPHONE }));

    const audioCbs: ((f: Int16Array) => void)[] = [], textCbs: ((l: { speaker: 'agent' | 'user'; text: string }) => void)[] = [];
    const myTrack = room.localParticipant!.trackPublications.values().next().value?.sid;
    room.registerTextStreamHandler('lk.transcription', async (reader) => {
      const a = reader.info.attributes ?? {};
      if (a['lk.transcription_final'] === 'false') return;
      const text = (await reader.readAll()).trim();
      if (!text) return;
      // The agent transcribes both sides; a segment of OUR track is the caller speaking.
      const speaker = myTrack && a['lk.transcribed_track_id'] === myTrack ? 'user' : 'agent';
      textCbs.forEach((cb) => cb({ speaker, text }));
    });
    let finish!: (r: { reason: string }) => void;
    const ended = new Promise<{ reason: string }>((r) => (finish = r));
    let agentIdentity: string | null = null, carry = new Int16Array(0);
    room.on(RoomEvent.TrackSubscribed, async (track, _pub, p) => {
      if (track.kind !== TrackKind.KIND_AUDIO || (agentIdentity && p.identity !== agentIdentity)) return;
      agentIdentity = p.identity;
      const reader = (new AudioStream(track, RATE, 1) as unknown as ReadableStream<InstanceType<typeof AudioFrame>>).getReader();
      for (;;) {
        const { value, done } = await reader.read();
        if (done) return;
        // Re-cut into 20 ms frames.
        const all = new Int16Array(carry.length + value.data.length); all.set(carry); all.set(value.data, carry.length);
        let k = 0;
        for (; k + FRAME <= all.length; k += FRAME) { const f = all.slice(k, k + FRAME); audioCbs.forEach((cb) => cb(f)); }
        carry = all.slice(k);
      }
    });
    room.on(RoomEvent.ParticipantDisconnected, (p) => { if (p.identity === agentIdentity) finish({ reason: 'agent left the room' }); });
    room.on(RoomEvent.Disconnected, () => finish({ reason: 'room closed' }));

    let chain = Promise.resolve();
    const session: Session = {
      remoteSessionId: `${roomName}/${dispatch.id}`, transport: 'livekit', joined: 'bridged',
      send: (f) => { chain = chain.then(() => source.captureFrame(new AudioFrame(f, RATE, 1, FRAME))).catch(() => {}); },
      onAudio: (cb) => { audioCbs.push(cb); },
      onTranscript: (cb) => { textCbs.push(cb); },
      ended,
      close: async () => { finish({ reason: 'closed by us' }); await room.disconnect().catch(() => {}); await svc.deleteRoom(roomName).catch(() => {}); },
    };
    return session;
  },
};
