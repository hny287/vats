export type Every = 'hourly' | 'daily' | 'weekly';

/** How far `tz`'s wall clock is ahead of UTC at instant `at`, in ms (e.g. +5:30 for Asia/Kolkata). */
export function tzOffset(tz: string, at: Date): number {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-US', { timeZone: tz, hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric', second: 'numeric' })
    .formatToParts(at).map((x) => [x.type, Number(x.value)]));
  return Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second) - Math.floor(at.getTime() / 1000) * 1000;
}

/**
 * When a schedule next fires, as a real instant. The times are wall-clock times in `tz` (the workspace time zone).
 * `atMinute` = minutes after midnight (daily/weekly) or past the hour (hourly).
 * ponytail: a time that doesn't exist on a daylight-saving jump day fires an hour later, which is what clocks do.
 */
export function nextRun(every: Every, atMinute: number, days: number[], from = new Date(), tz = 'UTC'): Date {
  const wall = nextWall(every, atMinute, days, new Date(from.getTime() + tzOffset(tz, from)));
  const guess = new Date(wall.getTime() - tzOffset(tz, wall));
  return new Date(wall.getTime() - tzOffset(tz, guess));
}

/** The next matching wall-clock time after `from`, both written as if they were UTC. */
function nextWall(every: Every, atMinute: number, days: number[], from: Date): Date {
  const m = Math.max(0, Math.round(atMinute));
  const d = new Date(from.getTime());
  d.setUTCSeconds(0, 0);
  if (every === 'hourly') {
    d.setUTCMinutes(m % 60);
    if (d <= from) d.setUTCHours(d.getUTCHours() + 1);
    return d;
  }
  d.setUTCHours(Math.floor(m / 60) % 24, m % 60);
  const allowed = every === 'weekly' && days.length ? new Set(days) : null;
  for (let k = 0; k < 8; k++) {
    if (d > from && (!allowed || allowed.has(d.getUTCDay()))) return d;
    d.setUTCDate(d.getUTCDate() + 1);
  }
  return d;
}
export const describeSchedule = (every: Every, atMinute: number, days: number[], tz = 'UTC') => {
  const hm = `${String(Math.floor(atMinute / 60) % 24).padStart(2, '0')}:${String(atMinute % 60).padStart(2, '0')} ${tz === 'UTC' ? 'UTC' : tz.split('/').pop()!.replace(/_/g, ' ')} time`;
  if (every === 'hourly') return `Every hour at :${String(atMinute % 60).padStart(2, '0')}`;
  if (every === 'daily') return `Every day at ${hm}`;
  const names = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  const set = [...days].sort();
  return `${set.join() === '1,2,3,4,5' ? 'Weekdays' : set.map((x) => names[x]).join(', ')} at ${hm}`;
};
