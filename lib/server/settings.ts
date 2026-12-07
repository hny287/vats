import { db } from '@/lib/server/db';

/**
 * Workspace settings (the `settings` table, one JSON value per key), with their defaults.
 * Read them through `setting(key)` so every reader sees the same defaults. Settings → each section saves one key.
 */
export const DEFAULTS = {
  workspace: { name: '', timezone: 'UTC' },
  run_defaults: { maxMinutes: 20, graceSeconds: 10, concurrency: 4, silenceSeconds: 3, retrySessionStart: true },
  retention: { recordingsDays: 30, dataDays: 365 },
  /** LiveKit: how many rooms may be open at once. Each run holds one room for its call. */
  rooms: { maxRooms: 10 },
  /** Sign-in rules. */
  security: { require2fa: false, sessionDays: 7, lockoutAttempts: 8, lockoutMinutes: 15 },
  /** When the judge's verdicts go to review, and what a regression compares against. */
  scoring: { reviewBelow: 0.6, baselineDays: 7 },
  /** Your own rates (USD) override the built-in price table; the cap pauses new runs for the rest of the month. */
  cost: { monthlyCapUsd: 0, prices: {} as Record<string, { inPerM?: number; outPerM?: number; perMin?: number }> },
};
export type SettingKey = keyof typeof DEFAULTS;

export async function setting<K extends SettingKey>(key: K): Promise<(typeof DEFAULTS)[K]> {
  const row = await db.selectFrom('settings').select('value').where('key', '=', key).executeTakeFirst();
  return { ...DEFAULTS[key], ...((row?.value ?? {}) as object) } as (typeof DEFAULTS)[K];
}

// ponytail: one workspace per process, so the zone is cached here for synchronous formatters (repo.ts);
// every app page load refreshes it through workspaceTz().
let current = 'UTC';
export const displayTz = () => current;

export const workspaceTz = async () => {
  const tz = (await setting('workspace')).timezone || 'UTC';
  try { new Intl.DateTimeFormat('en-US', { timeZone: tz }); current = tz; } catch { current = 'UTC'; }
  return current;
};

/** Bounds for numeric settings: [min, max]. Anything outside is clamped; unknown fields are dropped. */
const BOUNDS: Record<string, [number, number]> = {
  maxMinutes: [1, 120], graceSeconds: [0, 120], concurrency: [1, 32], silenceSeconds: [1, 30],
  recordingsDays: [1, 3650], dataDays: [1, 3650], maxRooms: [1, 500],
  sessionDays: [1, 30], lockoutAttempts: [3, 50], lockoutMinutes: [1, 1440],
  reviewBelow: [0, 1], baselineDays: [1, 90], monthlyCapUsd: [0, 1_000_000],
};

/** A settings value as saved from a form: only known fields, each coerced to its default's type and clamped. */
export function cleanSetting<K extends SettingKey>(key: K, input: Record<string, unknown>): (typeof DEFAULTS)[K] {
  const out: Record<string, unknown> = {};
  for (const [f, def] of Object.entries(DEFAULTS[key])) {
    const v = input[f];
    if (v === undefined || v === null || v === '') continue;
    if (typeof def === 'number') { const n = Number(v); if (Number.isFinite(n)) { const [lo, hi] = BOUNDS[f] ?? [-Infinity, Infinity]; out[f] = Math.min(hi, Math.max(lo, n)); } }
    else if (typeof def === 'boolean') out[f] = v === true || v === 'on' || v === 'true';
    else if (typeof def === 'string') out[f] = String(v).slice(0, 200);
    else if (f === 'prices' && typeof v === 'object') {
      // { "<model or platform name>": { inPerM, outPerM } or { perMin } }, USD.
      const prices: Record<string, Record<string, number>> = {};
      for (const [name, p] of Object.entries(v as Record<string, Record<string, unknown>>).slice(0, 100)) {
        const nm = name.trim().toLowerCase().slice(0, 80);
        const rate = Object.fromEntries(['inPerM', 'outPerM', 'perMin'].map((k) => [k, Number(p?.[k])]).filter(([, n]) => Number.isFinite(n as number) && (n as number) >= 0 && (n as number) < 10_000));
        if (nm && Object.keys(rate).length) prices[nm] = rate as Record<string, number>;
      }
      out[f] = prices;
    }
  }
  return { ...DEFAULTS[key], ...out } as (typeof DEFAULTS)[K];
}
