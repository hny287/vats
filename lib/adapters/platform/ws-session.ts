import WebSocket from 'ws';
import { FRAME } from '@/lib/engine/audio';
import type { Session, TranscriptLine } from './types';

export type Emit = {
  transcript: (l: TranscriptLine) => void;
  end: (reason: string) => void;
  /** Agent audio: PCM16 mono 16 kHz bytes, any length (cut into 20 ms frames here). */
  audio: (pcm: Buffer) => void;
  /** Send a control message to the platform. */
  send: (m: unknown) => void;
  /** The platform's id for this session, when it arrives after the socket opens. */
  sessionId: (id: string) => void;
};

/**
 * A WebSocket session: audio in and out as 16 kHz PCM16 mono, JSON control messages alongside.
 * Binary frames are raw PCM by default; platforms that wrap audio in JSON (base64) use encodeOut and onJson.
 * Used by the custom contract, Vapi, ElevenLabs Agents and Telnyx.
 */
export function wsSession(o: {
  url: string; headers?: Record<string, string>; remoteSessionId?: string;
  hello?: unknown;
  /** Sent when we close the session; null sends nothing. Default { type: 'end' } (our custom contract). */
  bye?: unknown;
  /** How our outgoing audio is framed on the wire; raw binary PCM by default. */
  encodeOut?: (frame: Int16Array) => string | Buffer;
  /** Incoming binary audio in another format (e.g. phone-line mu-law), turned into 16 kHz PCM16 bytes. */
  decodeIn?: (data: Buffer) => Buffer;
  /** Resolve only once a message passes this (e.g. the platform's "session created", which carries its id). */
  ready?: (msg: Record<string, unknown>) => boolean;
  onJson?: (msg: Record<string, unknown>, emit: Emit) => void;
}): Promise<Session> {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(o.url, { headers: o.headers });
    const audioCbs: ((f: Int16Array) => void)[] = [], textCbs: ((l: TranscriptLine) => void)[] = [];
    let carry = new Int16Array(0), odd: Buffer | null = null;
    let finish!: (r: { reason: string }) => void;
    const ended = new Promise<{ reason: string }>((r) => (finish = r));
    let session: Session | null = null, remoteId = o.remoteSessionId;
    const bye = o.bye === undefined ? { type: 'end', reason: 'run ended' } : o.bye;
    const pushPcm = (chunk: Buffer) => {
      // A message can end halfway through a sample: keep that byte for the next one. Dropping it would read every
      // later sample from the wrong byte, which sounds like loud crackling.
      const b = odd ? Buffer.concat([odd, chunk]) : chunk;
      odd = b.length % 2 ? Buffer.from(b.subarray(b.length - 1)) : null;
      const pcm = new Int16Array(b.buffer.slice(b.byteOffset, b.byteOffset + (b.length - (b.length % 2))));
      const all = new Int16Array(carry.length + pcm.length); all.set(carry); all.set(pcm, carry.length);
      let i = 0;
      for (; i + FRAME <= all.length; i += FRAME) { const f = all.slice(i, i + FRAME); audioCbs.forEach((cb) => cb(f)); }
      carry = all.slice(i);
    };
    const emit: Emit = {
      transcript: (l) => textCbs.forEach((cb) => cb(l)),
      end: (reason) => { finish({ reason }); ws.close(); },
      audio: pushPcm,
      send: (m) => { if (ws.readyState === WebSocket.OPEN) ws.send(typeof m === 'string' ? m : JSON.stringify(m)); },
      sessionId: (id) => { remoteId = id; if (session) session.remoteSessionId = id; },
    };
    const timer = setTimeout(() => { ws.terminate(); reject(new Error(`Session WebSocket did not get ready within 15 s: ${o.url.replace(/\?.*/, '')}`)); }, 15_000);
    const open = () => {
      clearTimeout(timer);
      session = {
        remoteSessionId: remoteId, transport: 'websocket', joined: 'bridged',
        send: (f) => { if (ws.readyState === WebSocket.OPEN) ws.send(o.encodeOut ? o.encodeOut(f) : Buffer.from(f.buffer, f.byteOffset, f.byteLength)); },
        onAudio: (cb) => audioCbs.push(cb),
        onTranscript: (cb) => textCbs.push(cb),
        ended,
        close: async () => { if (ws.readyState === WebSocket.OPEN) { try { if (bye !== null) ws.send(JSON.stringify(bye)); } catch {} ws.close(); } finish({ reason: 'closed by us' }); },
      };
      resolve(session);
    };

    ws.on('open', () => {
      if (o.hello) ws.send(JSON.stringify(o.hello));
      if (!o.ready) open();
    });
    ws.on('message', (data, isBinary) => {
      if (isBinary) { pushPcm(o.decodeIn ? o.decodeIn(data as Buffer) : (data as Buffer)); return; }
      let msg: Record<string, unknown>;
      try { msg = JSON.parse(String(data)); } catch { return; }
      const becameReady = !session && !!o.ready?.(msg);
      if (o.onJson) o.onJson(msg, emit);
      else {
        if (msg.type === 'transcript' && typeof msg.text === 'string') emit.transcript({ speaker: msg.speaker === 'user' ? 'user' : 'agent', text: msg.text, atMs: typeof msg.at_ms === 'number' ? msg.at_ms : undefined });
        if (msg.type === 'end') emit.end(String(msg.reason ?? 'agent ended'));
      }
      if (becameReady) open();
    });
    ws.on('close', (code, reason) => { clearTimeout(timer); finish({ reason: `connection closed${code && code !== 1000 ? ` (${code}${reason?.length ? `: ${String(reason).slice(0, 120)}` : ''})` : ''}` }); if (!session) reject(new Error(`Session closed before it was ready (${code})`)); });
    ws.on('error', (e) => { clearTimeout(timer); finish({ reason: `error: ${e.message}` }); reject(e); });
  });
}
