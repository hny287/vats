import { rmSync } from 'node:fs';
import path from 'node:path';
import { sql } from 'kysely';
import { db } from '@/lib/server/db';
import { RECORDINGS, deleteRemote } from '@/lib/server/storage';

/**
 * Applies Settings → Recordings and data: recordings older than recordingsDays are removed (runs and scores stay),
 * runs older than dataDays are deleted entirely. Runs still in progress are never touched.
 */
export async function applyRetention() {
  const rt = ((await db.selectFrom('settings').select('value').where('key', '=', 'retention').executeTakeFirst())?.value ?? {}) as { recordingsDays?: number; dataDays?: number };
  const recDays = Math.max(1, Number(rt.recordingsDays) || 30), dataDays = Math.max(1, Number(rt.dataDays) || 365);
  const done = ['done', 'stopped', 'error'];
  const old = await db.selectFrom('runs').select('id').where('status', 'in', done).where('created_at', '<', sql<Date>`now() - make_interval(days => ${dataDays})`).execute();
  for (const r of old) { rmSync(path.join(RECORDINGS, r.id), { recursive: true, force: true }); await deleteRemote(r.id); }
  if (old.length) await db.deleteFrom('runs').where('id', 'in', old.map((r) => r.id)).execute();
  const stale = await db.selectFrom('runs').select('id').where('status', 'in', done).where('created_at', '<', sql<Date>`now() - make_interval(days => ${recDays})`).execute();
  for (const r of stale) { rmSync(path.join(RECORDINGS, r.id), { recursive: true, force: true }); await deleteRemote(r.id); }
  return { runsDeleted: old.length, recordingsChecked: stale.length };
}
