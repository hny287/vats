// Self-check: the pacer plays audio at real-time speed, fills silence, caps the backlog, flushes, and resyncs after a stall.
// Run: pnpm tsx test/pacer.check.mts
import assert from 'node:assert/strict';
import { pacer } from '../lib/engine/pacer';
const sent: number[] = [];
const p = pacer({ send: (f) => sent.push(f[0]), maxMs: 200, cushionMs: 20 });
const frame = (v: number) => new Int16Array(320).fill(v);
p.tick(0); assert.deepEqual(sent, [0], 'nothing queued: one frame of silence');
for (let v = 1; v <= 5; v++) p.push(frame(v));          // a burst: 100 ms arrives at once
p.tick(10); assert.equal(sent.length, 1, 'not due yet: nothing sent 10 ms later');
p.tick(20); p.tick(40); p.tick(60);
assert.deepEqual(sent, [0, 1, 2, 3], 'one frame per 20 ms, in order, however fast it arrived');
for (let v = 10; v < 30; v++) p.push(frame(v));
assert.equal(p.backlogMs, 200, 'backlog capped at maxMs (oldest dropped)');
p.tick(80); assert.equal(sent.at(-1), 20, 'the oldest frames beyond the cap were the ones dropped');
p.flush(); p.tick(100); assert.equal(sent.at(-1), 0, 'after flush: silence');
const before = sent.length; p.tick(5000); assert.equal(sent.length, before + 1, 'after a long stall: resync, no burst of catch-up frames');

// The cushion: a talk spurt starts once 40 ms is queued (or the first frame has waited 40 ms), so a late frame doesn't
// break a word with silence. Frames come with their scheduled time on an even 20 ms grid.
{
  const out: [number, number][] = [];
  const q = pacer({ send: (f, at) => out.push([f[0], at]), cushionMs: 40 });
  q.tick(0); q.push(frame(1)); q.tick(20);
  assert.equal(out.at(-1)![0], 0, 'one frame queued: still waiting for the cushion');
  q.push(frame(2)); q.tick(40); q.tick(60);
  assert.deepEqual(out.slice(-2).map((x) => x[0]), [1, 2], 'cushion full: the spurt plays');
  q.push(frame(3)); q.tick(80); q.tick(100); q.tick(120);
  assert.deepEqual(out.slice(-3).map((x) => x[0]), [3, 0, 0], 'queue ran dry: silence, and the next spurt waits for a cushion again');
  assert.deepEqual(out.map((x) => x[1]), out.map((_, i) => i * 20), 'scheduled times on an even 20 ms grid');
  const r: number[] = []; const w = pacer({ send: (f) => r.push(f[0]), cushionMs: 40 });
  w.tick(0); w.push(frame(7)); w.tick(20); w.tick(40); w.tick(60);
  assert.deepEqual(r, [0, 0, 0, 7], 'a lone frame still plays once it has waited as long as the cushion');
}
console.log('pacer check ok');
