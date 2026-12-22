/**
 * The run worker: claims queued runs and executes them, several at once.
 * Started by pm2 as `vats-worker` (tsx with the react-server condition, so server-only modules load).
 */
import { sql } from 'kysely';
import { db } from '@/lib/server/db';
import { executeRun, rescoreRun } from './execute';
import { applyRetention } from './retention';
import { recordCost } from './cost';
import { recordPlatformTimings } from './timings';
import { fireDueSchedules } from './scheduler';
import { judgeFromConfig } from './judge';
import { checkAlerts, queueReviews } from './alerts';
import { averageScore } from '@/lib/call-plan';
import { notify } from '@/lib/server/notify';
import { writeSummary } from '@/lib/server/summary';
import { setting } from '@/lib/server/settings';
import { roomCount } from './room';
import { runTalk } from './talk';

/** Tell subscribers how a run ended, and about each regression it raised. */
async function announce(runId: string, alerts: { title: string; detail: string; severity?: string }[]) {
  const r = await db.selectFrom('runs').innerJoin('agents as t', 't.id', 'runs.target_id').select(['runs.status', 'runs.score', 'runs.error', 'runs.snapshot', 't.name as target']).where('runs.id', '=', runId).executeTakeFirst();
  if (!r || (r.snapshot as { split?: boolean }).split) return; // one call per case: the batch announces once, below
  const data = { runId, target: r.target, status: r.status, score: r.score };
  if (r.status === 'error') await notify('run.failed', { title: `Run failed: ${r.target}`, text: r.error ?? 'No error message.', runId, data });
  else await notify('run.finished', { title: `Run ${r.status === 'stopped' ? 'stopped' : 'finished'}: ${r.target} scored ${r.score ?? '—'}`, text: `Status ${r.status}. Score ${r.score ?? 'not scored'} out of 100.`, runId, data });
  for (const a of alerts) await notify('regression.opened', { title: `Regression: ${a.title} (${r.target})`, text: a.detail, runId, data: { ...data, severity: a.severity ?? null } });
}

/**
 * Closes batches whose runs have all ended, however they ended (scored, failed, stopped while queued, worker restart).
 * The status update picks each batch once, so a one-call-per-case batch is announced once.
 */
async function finishBatches() {
  // The age check leaves queueBatch time to insert all of a new batch's runs.
  const done = await sql<{ id: string; name: string }>`update batches b set status = 'done'
    where b.status = 'running' and b.created_at < now() - interval '15 seconds'
      and exists (select 1 from runs r where r.batch_id = b.id)
      and not exists (select 1 from runs r where r.batch_id = b.id and r.status not in ('done', 'stopped', 'error'))
    returning b.id, b.name`.execute(db);
  for (const b of done.rows) {
    const rs = await db.selectFrom('runs').innerJoin('agents as t', 't.id', 'runs.target_id').select(['runs.id', 'runs.status', 'runs.score', 'runs.snapshot', 't.name as target']).where('batch_id', '=', b.id).execute();
    if (!rs.some((r) => (r.snapshot as { split?: boolean }).split)) continue;
    const score = averageScore(rs), failed = rs.filter((r) => r.status === 'error').length;
    await notify(failed === rs.length ? 'run.failed' : 'run.finished', {
      title: `${b.name}: ${rs[0].target} scored ${score ?? '—'}`, text: `${rs.length} calls, one per case. Average score ${score ?? 'not scored'} out of 100.${failed ? ` ${failed} failed.` : ''}`,
      batchId: b.id, data: { batchId: b.id, runIds: rs.map((r) => r.id), target: rs[0].target, status: failed === rs.length ? 'error' : 'done', score, calls: rs.length, failed },
    }).catch((e) => console.error('notify failed', e));
  }
}

const active = new Set<string>();

async function limit() {
  const s = await db.selectFrom('settings').select('value').where('key', '=', 'run_defaults').executeTakeFirst();
  return Math.max(1, Math.min(32, Number((s?.value as { concurrency?: number } | undefined)?.concurrency ?? 4)));
}

async function claim(): Promise<string | null> {
  return db.transaction().execute(async (tx) => {
    // A batch's own "run at once" limit holds alongside the global one: skip its queued runs while that many are in progress.
    const r = await sql<{ id: string }>`select r.id from runs r left join batches b on b.id = r.batch_id
      where r.status = 'queued'
        and coalesce((r.metrics->>'retryAt')::timestamptz, '-infinity') <= now() -- waiting out a platform's call limit
        and (r.batch_id is null or (select count(*) from runs x where x.batch_id = r.batch_id and x.status in ('preparing','connecting','live','collecting','scoring')) < coalesce(b.concurrency, 1000))
      order by r.created_at for update of r skip locked limit 1`.execute(tx);
    const id = r.rows[0]?.id;
    if (id) await tx.updateTable('runs').set({ status: 'preparing' }).where('id', '=', id).execute();
    return id ?? null;
  });
}

/**
 * Settings → Room server → rooms at the same time. Counts the rooms LiveKit really has open (including any left
 * behind) and runs already claimed but not yet in a room, whichever is higher. LiveKit unreachable: runs in progress.
 */
let roomWaitLogged = 0;
async function roomsFree() {
  const { maxRooms } = await setting('rooms');
  const holding = Number((await db.selectFrom('runs').select((e) => e.fn.countAll<number>().as('n')).where('status', 'in', ['preparing', 'connecting', 'live']).executeTakeFirst())?.n ?? 0)
    + Number((await db.selectFrom('talk_sessions').select((e) => e.fn.countAll<number>().as('n')).where('status', 'in', ['connecting', 'live']).executeTakeFirst())?.n ?? 0);
  const open = await roomCount().catch(() => holding);
  if (Math.max(open, holding) < maxRooms) return true;
  if (Date.now() - roomWaitLogged > 60_000) { roomWaitLogged = Date.now(); console.log(`waiting for a LiveKit room: ${Math.max(open, holding)} of ${maxRooms} in use`); }
  return false;
}

/** Talk sessions (agent page → Talk): each gets its own room, so they wait for a free one like runs do. */
async function talks() {
  while (await roomsFree()) {
    const id = await db.transaction().execute(async (tx) => {
      const r = await sql<{ id: string }>`select id from talk_sessions where status = 'queued' order by created_at for update skip locked limit 1`.execute(tx);
      const row = r.rows[0];
      if (row) await tx.updateTable('talk_sessions').set({ status: 'connecting' }).where('id', '=', row.id).execute();
      return row?.id ?? null;
    });
    if (!id) return;
    void runTalk(id).catch(async (e) => {
      console.error(`[talk ${id.slice(0, 8)}] failed:`, e);
      await db.updateTable('talk_sessions').set({ status: 'error', error: (e as Error).message.slice(0, 500), ended_at: new Date().toISOString() }).where('id', '=', id).execute().catch(() => {});
    });
  }
}

async function tick() {
  while (active.size < (await limit()) && (await roomsFree())) {
    const id = await claim();
    if (!id) return;
    active.add(id);
    void (async () => {
      try {
        const judge = await judgeFromConfig(id);
        await executeRun(id, judge);
        // Back in the queue (the platform was at its call limit): nothing ended, so nothing to check, announce or price yet.
        if ((await db.selectFrom('runs').select('status').where('id', '=', id).executeTakeFirst())?.status === 'queued') return;
        const [alerts, reviews] = [await checkAlerts(id), await queueReviews(id)];
        if (alerts.length || reviews) console.log(`[run ${id.slice(0, 8)}] ${alerts.length} alert(s), ${reviews} judgment(s) sent for review`);
        await announce(id, alerts).catch((e) => console.error('notify failed', e));
        // The platforms' own timing (shown beside ours), before the summary, which uses it. Up to a minute: Vapi can take
        // 20 s or more to finalise one side's timing, and a summary without the target's would misread the tester's.
        await recordPlatformTimings(id, { attempts: 12, waitMs: 5000 }).catch((e) => console.error('platform timings failed', e));
        await writeSummary(id).then((s) => s && console.log(`[run ${id.slice(0, 8)}] summary written (${s.inTok} + ${s.outTok} tokens)`)).catch((e) => console.error(`[run ${id.slice(0, 8)}] summary failed:`, (e as Error).message));
        // Cost last: platforms finalise it shortly after the call ends, so this may wait a little. Never blocks a run.
        void recordCost(id).then((c) => c && console.log(`[run ${id.slice(0, 8)}] cost $${c.total.toFixed(4)}${c.complete ? '' : ' (some parts have no price)'}`)).catch((e) => console.error('cost failed', e));
      } catch (e) {
        console.error(`[run ${id.slice(0, 8)}] failed:`, e);
        await db.updateTable('runs').set({ status: 'error', error: (e as Error).message.slice(0, 500), ended_at: new Date().toISOString() }).where('id', '=', id).execute().catch(() => {});
        const alerts = await checkAlerts(id).catch(() => []);
        await announce(id, alerts).catch(() => {});
      } finally { active.delete(id); }
    })();
  }
}

/** Rescore requests: one at a time per run, alongside live runs. */
async function rescores() {
  const req = await db.transaction().execute(async (tx) => {
    const r = await sql<{ id: string; run_id: string }>`select id, run_id from run_rescores where status = 'queued' order by created_at for update skip locked limit 1`.execute(tx);
    const row = r.rows[0];
    if (row) await tx.updateTable('run_rescores').set({ status: 'running' }).where('id', '=', row.id).execute();
    return row ?? null;
  });
  if (!req) return;
  if (active.has(req.run_id)) { await db.updateTable('run_rescores').set({ status: 'queued' }).where('id', '=', req.id).execute(); return; }
  active.add(req.run_id);
  try {
    const prev = (await db.selectFrom('runs').select('score').where('id', '=', req.run_id).executeTakeFirst())?.score ?? null;
    await db.updateTable('run_rescores').set({ prev_score: prev }).where('id', '=', req.id).execute();
    const score = await rescoreRun(req.id, judgeFromConfig);
    await queueReviews(req.run_id).catch(() => 0);
    // If this is the target's latest run, recheck its alerts against the corrected scores (resolves ones that were wrong).
    const r = await db.selectFrom('runs').select(['target_id', 'created_at']).where('id', '=', req.run_id).executeTakeFirst();
    const newer = r ? await db.selectFrom('runs').select('id').where('target_id', '=', r.target_id).where('created_at', '>', r.created_at as never).where(sql<boolean>`snapshot->>'split' is null`).executeTakeFirst() : null;
    if (r && !newer) await announce(req.run_id, await checkAlerts(req.run_id)).catch(() => {});
    await db.updateTable('run_rescores').set({ status: 'done', new_score: score, finished_at: new Date().toISOString() }).where('id', '=', req.id).execute();
    await recordPlatformTimings(req.run_id, { attempts: 1 }).catch(() => {}); // the rescore rewrote metrics; the summary uses them
    await writeSummary(req.run_id).catch((e) => console.error(`[run ${req.run_id.slice(0, 8)}] summary failed:`, (e as Error).message));
    void recordCost(req.run_id, { attempts: 1 }).catch(() => {});
    console.log(`[run ${req.run_id.slice(0, 8)}] rescored: ${prev ?? '—'} → ${score ?? '—'}`);
  } catch (e) {
    console.error(`[run ${req.run_id.slice(0, 8)}] rescore failed:`, e);
    await db.updateTable('run_rescores').set({ status: 'error', error: (e as Error).message.slice(0, 500), finished_at: new Date().toISOString() }).where('id', '=', req.id).execute().catch(() => {});
  } finally { active.delete(req.run_id); }
}

// Runs left mid-flight by a previous worker cannot resume: their sessions are gone.
await db.updateTable('runs').set({ status: 'error', error: 'The worker restarted while this run was in progress.', ended_at: new Date().toISOString() }).where('status', 'in', ['preparing', 'connecting', 'live', 'collecting', 'scoring']).execute();
// Rescores interrupted by a restart are queued again (they only read stored data, so they can simply rerun).
await db.updateTable('run_rescores').set({ status: 'queued' }).where('status', '=', 'running').execute();
await db.updateTable('talk_sessions').set({ status: 'error', error: 'The worker restarted during this session.', ended_at: new Date().toISOString() }).where('status', 'in', ['connecting', 'live']).execute();
console.log('vats worker ready');
// Heartbeat for Settings → System: proves the worker is alive and says what it is doing.
const startedAt = new Date().toISOString();
const beat = () => db.insertInto('settings').values({ key: 'worker_status', value: JSON.stringify({ at: new Date().toISOString(), startedAt, pid: process.pid, active: active.size, node: process.version }) })
  .onConflict((oc) => oc.column('key').doUpdateSet({ value: JSON.stringify({ at: new Date().toISOString(), startedAt, pid: process.pid, active: active.size, node: process.version }), updated_at: new Date().toISOString() }))
  .execute().catch((e) => console.error('heartbeat failed', e));
void beat(); setInterval(beat, 10_000);
setInterval(() => { void finishBatches().catch((e) => console.error('batch finish failed', e)); void tick().catch((e) => console.error('tick failed', e)); void talks().catch((e) => console.error('talk tick failed', e)); void rescores().catch((e) => console.error('rescore tick failed', e)); }, 1500);
// Scheduled runs: checked every 30 s.
setInterval(() => { void fireDueSchedules().catch((e) => console.error('schedules failed', e)); }, 30_000);

// Retention: once at start, then hourly.
const retain = () => applyRetention().then((r) => { if (r.runsDeleted) console.log(`retention: deleted ${r.runsDeleted} old run(s)`); }).catch((e) => console.error('retention failed', e));
void retain(); setInterval(retain, 3_600_000);
