// Self-check: next run times for each frequency.
import assert from 'node:assert/strict';
import { nextRun } from '../lib/schedule';
const at = (s: string) => new Date(s);
assert.equal(nextRun('hourly', 15, [], at('2026-12-07T10:20:00Z')).toISOString(), '2026-12-07T11:15:00.000Z');
assert.equal(nextRun('hourly', 15, [], at('2026-12-07T10:10:00Z')).toISOString(), '2026-12-07T10:15:00.000Z');
assert.equal(nextRun('daily', 2 * 60, [], at('2026-12-07T01:00:00Z')).toISOString(), '2026-12-07T02:00:00.000Z');
assert.equal(nextRun('daily', 2 * 60, [], at('2026-12-07T02:00:00Z')).toISOString(), '2026-12-08T02:00:00.000Z');   // exactly now: next day
// 2026-12-07 is a Monday; weekdays at 09:30 from Friday evening → Monday
assert.equal(nextRun('weekly', 9 * 60 + 30, [1, 2, 3, 4, 5], at('2026-12-11T20:00:00Z')).toISOString(), '2026-12-14T09:30:00.000Z');
assert.equal(nextRun('weekly', 0, [0], at('2026-12-07T00:00:00Z')).toISOString(), '2026-12-13T00:00:00.000Z');       // Sundays
console.log('schedule check ok');
