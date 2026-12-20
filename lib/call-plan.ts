/** How a run's calls are set up: one call for the whole suite, or one per case. Shared by the Run page, the queue and the worker. */
export const MAX_AT_ONCE = 32, MAX_REPEAT = 5, MAX_MINUTES = 120;

export const clampInt = (v: unknown, lo: number, hi: number, fallback: number) => {
  const n = Math.round(Number(v));
  return Math.min(hi, Math.max(lo, Number.isFinite(n) && n !== 0 ? n : fallback));
};

/** Average of the calls that produced a score. A failed call is shown, not averaged. */
export function averageScore(runs: { status: string; score?: number | null }[]) {
  const xs = runs.filter((r) => r.status !== 'error' && typeof r.score === 'number').map((r) => r.score!);
  return xs.length ? Math.round(xs.reduce((a, b) => a + b, 0) / xs.length) : null;
}

/** How many calls really go at once, and what holds the rest back. */
export function startPlan(calls: number, atOnce: number, limits: { concurrency: number; maxRooms: number }) {
  const n = Math.min(calls, atOnce, limits.concurrency, limits.maxRooms);
  const heldBy = n === Math.min(calls, atOnce) ? null : limits.maxRooms < limits.concurrency ? 'rooms' as const : 'workspace' as const;
  return { now: n, waiting: calls - n, heldBy };
}
