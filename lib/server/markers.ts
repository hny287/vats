import { createHmac, timingSafeEqual } from 'node:crypto';

const key = () => { const s = process.env.APP_SECRET; if (!s) throw new Error('APP_SECRET is not set.'); return `markers:${s}`; };
const sig = (runId: string) => createHmac('sha256', key()).update(runId).digest('base64url');

/** A per-run bearer token the tester uses for start_case / end_case. */
export const markerToken = (runId: string) => `${runId}.${sig(runId)}`;
export function runFromToken(token: string): string | null {
  const i = token.lastIndexOf('.');
  if (i < 1) return null;
  const runId = token.slice(0, i), given = Buffer.from(token.slice(i + 1)), want = Buffer.from(sig(runId));
  return given.length === want.length && timingSafeEqual(given, want) ? runId : null;
}
export const markersUrl = () => `${(process.env.PUBLIC_URL || 'http://127.0.0.1:3200').replace(/\/$/, '')}/api/markers`;
