// One call per case: limits, averages and the briefing. Run: pnpm tsx --conditions=react-server --env-file=.env test/call-plan.check.mts
import assert from 'node:assert/strict';
import { averageScore, casesDoneAt, clampInt, isCapacityError, startPlan } from '../lib/call-plan';
import { briefing, setupTurn } from '../worker/execute';

assert.deepEqual(startPlan(12, 12, { concurrency: 8, maxRooms: 10 }), { now: 8, waiting: 4, heldBy: 'workspace' });
assert.deepEqual(startPlan(12, 12, { concurrency: 32, maxRooms: 10 }), { now: 10, waiting: 2, heldBy: 'rooms' });
assert.deepEqual(startPlan(12, 3, { concurrency: 8, maxRooms: 10 }), { now: 3, waiting: 9, heldBy: null });
assert.deepEqual(startPlan(2, 8, { concurrency: 8, maxRooms: 10 }), { now: 2, waiting: 0, heldBy: null });

assert.equal(averageScore([{ status: 'done', score: 80 }, { status: 'done', score: 60 }, { status: 'error', score: 0 }, { status: 'live' }]), 70);
assert.equal(averageScore([{ status: 'error', score: null }]), null);
assert.equal(averageScore([{ status: 'done', score: 0 }]), 0, 'a real zero counts');

assert.equal(clampInt('', 1, 120, 20), 20);
assert.equal(clampInt('abc', 1, 120, 20), 20);
assert.equal(clampInt(500, 1, 120, 20), 120);
assert.equal(clampInt(-3, 1, 120, 20), 1);

const c = { key: 'c4', title: 'Refund', intent: 'get a refund', expected: 'refunded', details: 'order 4471' };
const one = briefing([c], 'ABOUT', true), all = briefing([c], 'ABOUT');
assert.ok(!/every case|remaining cases|next case|all cases|last case/i.test(one), 'split: nothing about other cases');
for (const t of [one, all]) assert.ok(t.includes('[c4] Refund') && t.includes('order 4471') && t.includes('start_case(case_id)') && t.endsWith('ABOUT'));
assert.ok(all.includes('Cover every case below in this one call.'));
// A platform at its limit of calls at once: the run waits and retries instead of failing.
assert.ok(isCapacityError('error: Vapi: 400 {"message":"Over Concurrency Limit.","error":"Bad Request","statusCode":400}'));
assert.ok(isCapacityError('Retell: 429 Too Many Requests'));
assert.ok(!isCapacityError('error: connect ECONNREFUSED 127.0.0.1:8790'));
assert.ok(!isCapacityError('Vapi: 400 {"message":["voice.property name should not exist"]}'));

// The call ends only when the tester is through its cases, whatever order it takes them in.
const s = (key: string, at: number) => ({ kind: 'case_start', key, at }), e = (key: string, at: number) => ({ kind: 'case_end', key, at }), K = ['c1', 'c2', 'c3'];
assert.equal(casesDoneAt(K, [s('c3', 1), e('c3', 2)], 10), 60_002, 'last listed case first: the others get time to start');
assert.equal(casesDoneAt(K, [s('c3', 1), e('c3', 2), s('c1', 70_000)], 10), null, 'a case is open');
assert.equal(casesDoneAt(K, [s('c3', 1), e('c3', 2), s('c1', 3), e('c1', 4), s('c2', 5), e('c2', 6)], 10), 16, 'all done: grace');
assert.equal(casesDoneAt(K, [s('c1', 1), e('c1', 2)], 10), null);
assert.equal(casesDoneAt(['c1'], [s('c1', 1), e('c1', 2), s('c2', 3)], 10), 12, 'markers for cases outside this call are ignored');
assert.equal(casesDoneAt([], [], 10), null);

// Calls connect one at a time, in order, and releasing twice is harmless.
const order: number[] = [];
await Promise.all([1, 2, 3].map(async (n) => { const done = await setupTurn(); order.push(n); await new Promise((r) => setTimeout(r, 5)); order.push(-n); done(); done(); }));
assert.deepEqual(order, [1, -1, 2, -2, 3, -3]);
console.log('call-plan: ok');
process.exit(0);
