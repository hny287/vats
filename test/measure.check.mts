// Self-check: case segmentation from markers (run fab17605: c1–c5 marked, call ended before c6).
import assert from 'node:assert/strict';
import { caseSegments } from '../worker/measure';
const turn = (side: 'tester' | 'target', start: number) => ({ n: 0, side, start, end: start + 1000, latency: null, text: '', caseKey: null as string | null });
const ts = [turn('tester', 7608), turn('target', 13000), turn('tester', 25000), turn('tester', 210000), turn('tester', 441000)];
const m = (kind: string, key: string, at: number) => ({ kind, key, at });
const marks = [m('case_start', 'c1', 22410), m('case_end', 'c1', 197865), m('case_start', 'c2', 200107), m('case_end', 'c2', 313007), m('case_start', 'c5', 440518)];
const segs = caseSegments(['c1', 'c2', 'c5', 'c6'], marks, ts as never, 443314);
assert.deepEqual(segs.map((s) => s.key), ['c1', 'c2', 'c5']);                 // c6 not reached: no segment
assert.deepEqual(ts.map((t) => t.caseKey), [null, null, 'c1', 'c2', 'c5']);    // greeting belongs to no case
// No markers at all: fallback still splits tester turns across cases.
const ts2 = [turn('tester', 1000), turn('tester', 5000)];
assert.deepEqual(caseSegments(['c1', 'c2'], [], ts2 as never, 9000).map((s) => s.key), ['c1', 'c2']);
console.log('measure check ok');

// Response latency counts only the first turn after the other side spoke. A speaker pausing mid-answer (turns split by a
// pause) is not a new response: run 6a81fe64 reported a 17.2 s "response" that was the target continuing its own answer.
{
  const { turns } = await import('../worker/measure');
  const seg = (side: 'tester' | 'target', start: number, end: number) => ({ side, start, end });
  const t = turns([seg('tester', 0, 76900), seg('target', 80100, 83400), seg('target', 84900, 92900), seg('target', 94100, 115000), seg('tester', 117900, 119100)]);
  assert.deepEqual(t.map((x) => x.latency), [null, 3200, null, null, 2900]);
  console.log('latency counts first responses only ok');
}

// No markers, AI split given: its segments are used, turns assigned by them.
const ts3 = [turn('tester', 1000), turn('target', 3000), turn('tester', 20000), turn('tester', 40000)];
const segs3 = caseSegments(['c1', 'c2'], [], ts3 as never, 50000, [{ key: 'c1', start: 1000, end: 15000 }, { key: 'c2', start: 20000, end: 45000 }]);
assert.deepEqual(segs3.map((x) => [x.key, x.boundary]), [['c1', 'inferred'], ['c2', 'inferred']]);
assert.deepEqual(ts3.map((t) => t.caseKey), ['c1', 'c1', 'c2', 'c2']);
console.log('measure AI-split check ok');

// Long silences count only the target's: before it answers, or inside its own turn. The tester's thinking time doesn't.
{
  const { metrics } = await import('../worker/measure');
  const seg = (side: 'tester' | 'target', start: number, end: number) => ({ side, start, end });
  const segs = [
    seg('target', 0, 2000),      // greeting
    seg('tester', 6000, 7000),   // tester thought 4 s: not counted
    seg('target', 11000, 12000), // target slow to answer (4 s): counted
    seg('target', 16000, 17000), // target paused mid-turn (4 s): counted
    seg('tester', 18000, 19000), // quick tester reply
  ];
  const m = metrics([], segs, 0, 20000);
  if (m.silences_over_3s !== 2 || m.silences_slow_answer !== 1 || m.silences_mid_turn !== 1 || m.longest_silence !== 4000) throw new Error(`target-only silences wrong: ${JSON.stringify(m)}`);
  console.log('target-only silences ok');
}
