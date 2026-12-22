/** How a run's calls are set up: one call for the whole suite, or one per case. Shared by the Run page, the queue and the worker. */
export const MAX_AT_ONCE = 32, MAX_REPEAT = 5, MAX_MINUTES = 120;

export const clampInt = (v: unknown, lo: number, hi: number, fallback: number) => {
  const n = Math.round(Number(v));
  return Math.min(hi, Math.max(lo, Number.isFinite(n) && n !== 0 ? n : fallback));
};

/** Platforms that can run a call as a phone line (8 kHz mu-law between VATS and the platform). */
export const PHONE_LINE_PLATFORMS = ['vapi'];

/** A platform refusing a session because the account is at its limit of calls at once (e.g. Vapi's "Over Concurrency Limit"). */
export const isCapacityError = (message: string) => /concurrency limit|too many (concurrent|calls|sessions|requests)|rate.?limit|\b429\b/i.test(message);
/** A call the platform refused for capacity waits this long, this many times (10 minutes), before it fails. */
export const CAPACITY_RETRY = { everyMs: 20_000, times: 30 };

/** Average of the calls that produced a score. A failed call is shown, not averaged. */
export function averageScore(runs: { status: string; score?: number | null }[]) {
  const xs = runs.filter((r) => r.status !== 'error' && typeof r.score === 'number').map((r) => r.score!);
  return xs.length ? Math.round(xs.reduce((a, b) => a + b, 0) / xs.length) : null;
}

/**
 * When the tester is finished, on the room clock, or null while it is not. It may take the cases in any order, so this
 * waits for all of them. A marker can get lost: if the last listed case has ended, none is open and nothing new starts
 * for a minute, the rest are not coming.
 */
export function casesDoneAt(keys: string[], markers: { kind: string; key: string; at: number }[], graceMs: number) {
  const own = markers.filter((m) => keys.includes(m.key)), at = (kind: string, key: string) => Math.max(-1, ...own.filter((m) => m.kind === kind && m.key === key).map((m) => m.at));
  const ended = keys.filter((k) => at('case_end', k) >= 0);
  if (!keys.length || !ended.includes(keys[keys.length - 1]) || keys.some((k) => at('case_start', k) > at('case_end', k))) return null;
  return Math.max(...own.map((m) => m.at)) + (ended.length === keys.length ? graceMs : Math.max(graceMs, 60_000));
}

/** How many calls really go at once, and what holds the rest back. */
export function startPlan(calls: number, atOnce: number, limits: { concurrency: number; maxRooms: number }) {
  const n = Math.min(calls, atOnce, limits.concurrency, limits.maxRooms);
  const heldBy = n === Math.min(calls, atOnce) ? null : limits.maxRooms < limits.concurrency ? 'rooms' as const : 'workspace' as const;
  return { now: n, waiting: calls - n, heldBy };
}
