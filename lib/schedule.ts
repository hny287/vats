/** When a schedule next fires, in UTC. `atMinute` = minutes after midnight (daily/weekly) or past the hour (hourly). */
export type Every = 'hourly' | 'daily' | 'weekly';
export function nextRun(every: Every, atMinute: number, days: number[], from = new Date()): Date {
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
export const describeSchedule = (every: Every, atMinute: number, days: number[]) => {
  const hm = `${String(Math.floor(atMinute / 60) % 24).padStart(2, '0')}:${String(atMinute % 60).padStart(2, '0')} UTC`;
  if (every === 'hourly') return `Every hour at :${String(atMinute % 60).padStart(2, '0')}`;
  if (every === 'daily') return `Every day at ${hm}`;
  const names = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  const set = [...days].sort();
  return `${set.join() === '1,2,3,4,5' ? 'Weekdays' : set.map((x) => names[x]).join(', ')} at ${hm}`;
};
