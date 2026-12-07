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
// Workspace time zones: 02:00 in Kolkata (+5:30) is 20:30 UTC the day before
assert.equal(nextRun('daily', 2 * 60, [], at('2026-12-07T12:00:00Z'), 'Asia/Kolkata').toISOString(), '2026-12-07T20:30:00.000Z');
// Weekdays 09:00 New York: Monday in winter (-5) is 14:00 UTC; in summer (-4) 13:00 UTC
assert.equal(nextRun('weekly', 9 * 60, [1, 2, 3, 4, 5], at('2026-12-12T12:00:00Z'), 'America/New_York').toISOString(), '2026-12-14T14:00:00.000Z');
assert.equal(nextRun('weekly', 9 * 60, [1, 2, 3, 4, 5], at('2026-07-04T12:00:00Z'), 'America/New_York').toISOString(), '2026-07-06T13:00:00.000Z');
// Across the spring-forward night in London: 01:30 doesn't exist on 2027-03-28, fires at 02:30 local (01:30 UTC)
assert.equal(nextRun('daily', 90, [], at('2027-03-27T12:00:00Z'), 'Europe/London').toISOString(), '2027-03-28T01:30:00.000Z');
// Hourly ignores the zone's whole-hour offset but keeps half-hour ones: :15 in Kolkata is :45 UTC
assert.equal(nextRun('hourly', 15, [], at('2026-12-07T10:50:00Z'), 'Asia/Kolkata').toISOString(), '2026-12-07T11:45:00.000Z');
console.log('schedule check ok');
