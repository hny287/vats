// One call per case: limits, averages and the briefing. Run: pnpm tsx --conditions=react-server --env-file=.env test/call-plan.check.mts
import assert from 'node:assert/strict';
import { averageScore, clampInt, startPlan } from '../lib/call-plan';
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
// Calls connect one at a time, in order, and releasing twice is harmless.
const order: number[] = [];
await Promise.all([1, 2, 3].map(async (n) => { const done = await setupTurn(); order.push(n); await new Promise((r) => setTimeout(r, 5)); order.push(-n); done(); done(); }));
assert.deepEqual(order, [1, -1, 2, -2, 3, -3]);
console.log('call-plan: ok');
process.exit(0);
