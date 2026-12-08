// Why a run ended early, in words (worker/execute.ts explainEnd). Run: pnpm tsx --conditions=react-server test/end-note.check.mts
import assert from 'node:assert/strict';
import { explainEnd } from '../worker/execute';

// Run e577739f: tester started c2 at 90.6 s, never spoke again, Vapi hung up on silence.
const markers = [{ kind: 'case_start', key: 'c1', at: 23_292 }, { kind: 'case_end', key: 'c1', at: 90_583 }, { kind: 'case_start', key: 'c2', at: 90_589 }];
const turns = [{ side: 'tester', start: 26_298 }, { side: 'target', start: 91_983 }];
assert.equal(explainEnd('tester: silence-timed-out', markers, turns), 'The tester started c2 but never spoke after it, so the call ended (tester: silence-timed-out).');

// The tester did speak after its last case_start: fall back to the platform's reason.
const spoke = [...turns, { side: 'tester', start: 95_000 }];
assert.equal(explainEnd('tester: silence-timed-out', markers, spoke), 'The tester went silent and its platform hung up (silence-timed-out).');
assert.equal(explainEnd('target: connection closed', markers, spoke), "The target's connection closed (connection closed).");
assert.equal(explainEnd('target: customer-ended-call', [], []), 'The target hung up (customer-ended-call).');
console.log('end-note: ok');
