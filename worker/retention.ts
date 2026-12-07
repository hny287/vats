import { rmSync } from 'node:fs';
import path from 'node:path';
import { sql } from 'kysely';
import { db } from '@/lib/server/db';
import { setting } from '@/lib/server/settings';
import { RECORDINGS, deleteRemote } from '@/lib/server/storage';

/**
 * Applies Settings → Recordings and data: recordings older than recordingsDays are removed (runs and scores stay),
 * runs older than dataDays are deleted entirely. Runs still in progress are never touched.
 */
export async function applyRetention(now?: { recordingsDays?: number; dataDays?: number }) {
  // `now` (Settings → Recordings and data → Delete now): only what it names, with its own ages.
  const rt = now ?? await setting('retention');
  const recDays = rt.recordingsDays ? Math.max(1, rt.recordingsDays) : null, dataDays = rt.dataDays ? Math.max(1, rt.dataDays) : null;
  const done = ['done', 'stopped', 'error'];
  const old = dataDays === null ? [] : await db.selectFrom('runs').select('id').where('status', 'in', done).where('created_at', '<', sql<Date>`now() - make_interval(days => ${dataDays})`).execute();
  for (const r of old) { rmSync(path.join(RECORDINGS, r.id), { recursive: true, force: true }); await deleteRemote(r.id); }
  if (old.length) await db.deleteFrom('runs').where('id', 'in', old.map((r) => r.id)).execute();
  const stale = recDays === null ? [] : await db.selectFrom('runs').select('id').where('status', 'in', done).where('created_at', '<', sql<Date>`now() - make_interval(days => ${recDays})`).execute();
  for (const r of stale) { rmSync(path.join(RECORDINGS, r.id), { recursive: true, force: true }); await deleteRemote(r.id); }
  // The audit log is kept as long as runs are (the hourly pass only, not a one-off "delete now").
  if (!now && dataDays !== null) await db.deleteFrom('audit_log').where('at', '<', sql<Date>`now() - make_interval(days => ${dataDays})`).execute();
  return { runsDeleted: old.length, recordingsDeleted: stale.length };
}
