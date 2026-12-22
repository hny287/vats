// Self-check: wsSession in both modes, against a local WebSocket server.
import assert from 'node:assert/strict';
import { WebSocketServer } from 'ws';
import { wsSession } from '../lib/adapters/platform/ws-session';

const wss = new WebSocketServer({ port: 0 });
const port = (wss.address() as { port: number }).port;
const got: string[] = [];
// Two frames of a known ramp, sent in pieces with odd byte counts (a sample split across messages).
const RAMP = Int16Array.from({ length: 640 }, (_, i) => i * 37 - 11000);
wss.on('connection', (ws, req) => {
  if (req.url === '/split') {
    const bytes = Buffer.from(RAMP.buffer);
    let at = 0;
    setTimeout(() => { for (const n of [3, 637, 1, 639]) { ws.send(bytes.subarray(at, at + n), { binary: true }); at += n; } }, 100); // after the client listens
    return;
  }
  if (req.url === '/raw') {                       // Vapi-like: raw PCM both ways, ready on open
    ws.on('message', (d, bin) => { if (bin) ws.send(d, { binary: true }); else got.push(`raw:${String(d)}`); });
  } else {                                        // ElevenLabs/Telnyx-like: hello first, then "session created", JSON audio, ping
    ws.on('message', (d) => {
      const m = JSON.parse(String(d));
      if (m.type === 'hello') { ws.send(JSON.stringify({ type: 'created', id: 'conv-42' })); ws.send(JSON.stringify({ type: 'ping', n: 7 })); }
      if (m.type === 'pong') got.push(`pong:${m.n}`);
      if (m.audio) ws.send(JSON.stringify({ type: 'audio', b64: m.audio }));
    });
  }
});

// 1. raw mode: echo 640 bytes = one 20 ms frame
const a = await wsSession({ url: `ws://127.0.0.1:${port}/raw` });
const backA = new Promise<Int16Array>((r) => a.onAudio(r));
a.send(new Int16Array(320).fill(5));
assert.equal((await backA)[0], 5);
await a.close();
await new Promise((r) => setTimeout(r, 100));
assert.ok(got.some((x) => x.startsWith('raw:') && x.includes('"end"')), 'custom contract still gets its goodbye');

// 1b. audio split at odd byte boundaries comes out sample for sample (a dropped byte would shift every later sample: crackle)
const s = await wsSession({ url: `ws://127.0.0.1:${port}/split`, bye: null });
const frames: Int16Array[] = [];
await Promise.race([new Promise<void>((r) => s.onAudio((f) => { frames.push(f); if (frames.length === 2) r(); })), new Promise((r) => setTimeout(r, 2000))]);
assert.equal(frames.length, 2, 'all 640 samples arrive as two frames');
assert.deepEqual([...frames[0], ...frames[1]], [...RAMP], 'odd-length audio messages keep every sample intact');
await s.close();

// 2. JSON mode: resolves only after "created", picks up the session id, answers ping, decodes base64 audio
const b = await wsSession({
  url: `ws://127.0.0.1:${port}/json`, hello: { type: 'hello' }, bye: null,
  encodeOut: (f) => JSON.stringify({ audio: Buffer.from(f.buffer, f.byteOffset, f.byteLength).toString('base64') }),
  ready: (m) => m.type === 'created',
  onJson: (m, emit) => {
    if (m.type === 'created') emit.sessionId(String(m.id));
    if (m.type === 'ping') emit.send({ type: 'pong', n: m.n });
    if (m.type === 'audio') emit.audio(Buffer.from(String(m.b64), 'base64'));
  },
});
assert.equal(b.remoteSessionId, 'conv-42');
const backB = new Promise<Int16Array>((r) => b.onAudio(r));
b.send(new Int16Array(320).fill(9));
assert.equal((await backB)[0], 9);
await new Promise((r) => setTimeout(r, 100));
assert.ok(got.includes('pong:7'));
await b.close();
wss.close();
console.log('ws-session check ok');
process.exit(0);
