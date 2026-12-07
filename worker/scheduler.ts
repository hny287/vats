import { sql } from 'kysely';
import { db } from '@/lib/server/db';
import { queueBatch } from '@/lib/server/runs';
import { nextRun, type Every } from '@/lib/schedule';
import { workspaceTz } from '@/lib/server/settings';

/**
 * Starts every enabled schedule that is due, as a batch, and moves it to its next time. Each due schedule is claimed
 * under a row lock, so two workers can never start the same one twice. A schedule whose tester, target or suite is
 * gone still moves on, with the error logged, so it cannot fire in a loop.
 */
export async function fireDueSchedules() {
  const tz = await workspaceTz();
  for (;;) {
    const s = await db.transaction().execute(async (tx) => {
      const r = await sql<{ id: string; name: string; tester_id: string; target_ids: string[]; suite_id: string; sheet_id: string; repeat: number; concurrency: number; every: Every; at_minute: number; days: number[] }>`
        select id, name, tester_id, target_ids, suite_id, sheet_id, repeat, concurrency, every, at_minute, days from schedules
        where enabled and next_run_at <= now() order by next_run_at for update skip locked limit 1`.execute(tx);
      const row = r.rows[0];
      if (row) await tx.updateTable('schedules').set({ next_run_at: nextRun(row.every, row.at_minute, row.days, new Date(), tz).toISOString(), last_run_at: new Date().toISOString() }).where('id', '=', row.id).execute();
      return row ?? null;
    });
    if (!s) return;
    try {
      const day = new Date().toISOString().slice(0, 16).replace('T', ' ');
      const b = await queueBatch({ name: `${s.name} · ${day} UTC`, tester: s.tester_id, targets: s.target_ids, suite: s.suite_id, sheet: s.sheet_id, repeat: s.repeat, concurrency: s.concurrency });
      await db.updateTable('schedules').set({ last_batch_id: b.id }).where('id', '=', s.id).execute();
      console.log(`schedule "${s.name}": started batch ${b.id.slice(0, 8)} (${b.runs} runs)`);
    } catch (e) {
      console.error(`schedule "${s.name}" could not start: ${(e as Error).message}`);
    }
  }
}
