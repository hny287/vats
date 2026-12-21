/**
 * Two local voice agents for end-to-end tests, speaking our custom WebSocket contract (lib/adapters/platform/custom.ts).
 *   ws://127.0.0.1:8790/target  answers like a support agent
 *   ws://127.0.0.1:8790/tester  works through two cases and sends start_case / end_case to the run's marker webhook
 * They speak pre-recorded clips (test/fixtures/voices, made with Piper, test-only) and take turns by listening for silence.
 */
import { readFileSync } from 'node:fs';
import { WebSocketServer, type WebSocket } from 'ws';
import { FRAME, RATE, frames, readWav, resample, rms } from '@/lib/engine/audio';

const DIR = new URL('../fixtures/voices/', import.meta.url).pathname;
const script = JSON.parse(readFileSync(`${DIR}script.json`, 'utf8')) as Record<'target' | 'tester', string[]>;
const clip = (side: string, i: number) => { const w = readWav(`${DIR}${side}-${i}.wav`); return resample(w.samples, w.rate); };
const PORT = Number(process.env.TEST_AGENTS_PORT ?? 8790);
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

// Tester markers: before line n, send these; after the last line, end the last case.
const BEFORE: Record<number, [string, string][]> = { 0: [['start_case', 'c1']], 2: [['end_case', 'c1'], ['start_case', 'c2']] };
const AFTER_LAST: [string, string][] = [['end_case', 'c2']];

function agent(ws: WebSocket, role: 'target' | 'tester') {
  const lines = script[role];
  let t0 = 0, next = 0, speaking = false, heardSpeech = false, lastLoud = 0, markers: { url: string; token: string } | null = null, done = false;
  // Silence is timed by the clock: a platform that goes quiet may stop sending frames altogether.
  const timer = setInterval(async () => {
    if (speaking || done || !heardSpeech || next >= lines.length || Date.now() - lastLoud < 700) return;
    heardSpeech = false; speaking = true;
    // The agent's own reply time: silence since the other side last spoke, plus its "thinking". Compare with VATS's measured latency.
    const quiet = Date.now() - lastLoud, t = think(); await sleep(t);
    console.log(`[${role}] line ${next}: true reply gap ${quiet + t} ms (heard silence ${quiet} + think ${Math.round(t)})`);
    await speak(next++);
  }, 50);
  ws.on('close', () => clearInterval(timer));
  const think = role === 'target' ? () => 650 + Math.random() * 600 : () => 350 + Math.random() * 250;

  const mark = async (tool: string, caseId: string) => {
    if (!markers) return;
    try { await fetch(markers.url, { method: 'POST', headers: { 'content-type': 'application/json', authorization: `Bearer ${markers.token}` }, body: JSON.stringify({ tool, case_id: caseId }) }); }
    catch (e) { console.error(`[${role}] marker failed`, (e as Error).message); }
  };

  async function speak(i: number) {
    speaking = true;
    for (const [tool, c] of role === 'tester' ? BEFORE[i] ?? [] : []) await mark(tool, c);
    ws.send(JSON.stringify({ type: 'transcript', speaker: 'agent', text: lines[i], at_ms: Date.now() - t0 }));
    const start = Date.now();
    let n = 0;
    for (const f of frames(clip(role, i))) {
      if (ws.readyState !== ws.OPEN) return;
      ws.send(Buffer.from(f.buffer));
      n++;
      const wait = start + n * (FRAME / RATE) * 1000 - Date.now();
      if (wait > 0) await sleep(wait);
    }
    speaking = false; heardSpeech = false;
    if (i === lines.length - 1) {
      done = true;
      if (role === 'tester') { for (const [tool, c] of AFTER_LAST) await mark(tool, c); await sleep(2500); ws.send(JSON.stringify({ type: 'end', reason: 'tester finished all cases' })); ws.close(); }
    }
  }

  ws.on('message', async (data, isBinary) => {
    if (!isBinary) {
      const m = JSON.parse(String(data));
      if (m.type === 'start') {
        t0 = Date.now(); markers = m.markers;
        console.log(`[${role}] start run=${m.run_id} briefing=${m.briefing ? `${String(m.briefing).length} chars` : 'none'}`);
        if (role === 'target') { await sleep(800); await speak(next++); }
      }
      if (m.type === 'end') ws.close();
      return;
    }
    if (speaking || done || next >= lines.length) return;
    const b = data as Buffer;
    const loud = rms(new Int16Array(b.buffer.slice(b.byteOffset, b.byteOffset + b.length - (b.length % 2)))) > 500;
    if (loud) { heardSpeech = true; lastLoud = Date.now(); }
  });
}

// 127.0.0.1 by default; 0.0.0.0 in docker compose, so the worker container can reach it (TEST_AGENTS_BIND).
const wss = new WebSocketServer({ host: process.env.TEST_AGENTS_BIND ?? '127.0.0.1', port: PORT });
wss.on('connection', (ws, req) => {
  const role = req.url?.startsWith('/tester') ? 'tester' : 'target';
  console.log(`[${role}] connected`);
  agent(ws, role);
});
console.log(`test agents listening on ws://127.0.0.1:${PORT}/{tester,target}`);
