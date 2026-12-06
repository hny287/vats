// Self-check (uses the database, cleans up after itself): open → repeat → auto-resolve for the latency rule.
import assert from 'node:assert/strict';
import { db } from '../lib/server/db';
import { checkAlerts } from '../worker/alerts';

const suite = await db.selectFrom('suites').select('id').executeTakeFirstOrThrow();
const sheet = await db.selectFrom('scoring_sheets').select('id').executeTakeFirstOrThrow();
const [tester, target] = await Promise.all(['tester', 'target'].map((role) => db.insertInto('agents').values({ role, platform: 'custom', remote_id: `qa-alerts-${role}-${Date.now()}`, name: `QA alerts ${role}`, config: '{}', reachable: true, version: 'v1' }).returning('id').executeTakeFirstOrThrow()));
const rule = await db.selectFrom('alert_rules').select(['id', 'enabled']).where('condition', '@>', JSON.stringify({ metric: 'p50' }) as never).executeTakeFirstOrThrow();
await db.updateTable('alert_rules').set({ enabled: true }).where('id', '=', rule.id).execute();
let t = Date.now() - 3600_000;
const runAt = async (p50: number) => {
  t += 60_000;
  const r = await db.insertInto('runs').values({ tester_id: tester.id, target_id: target.id, suite_id: suite.id, sheet_id: sheet.id, status: 'done', score: 80, target_version: 'v1', snapshot: '{}', metrics: JSON.stringify({ p50, talkOvers: 0 }), created_at: new Date(t).toISOString() }).returning('id').executeTakeFirstOrThrow();
  return r.id;
};
const mine = () => db.selectFrom('alerts').select(['state', 'occurrences', 'resolved_note', 'metric']).where('target_id', '=', target.id).where('rule_id', '=', rule.id).execute();
try {
  for (const p of [1000, 1050, 980]) await checkAlerts(await runAt(p));          // history, no alert
  assert.equal((await mine()).length, 0);
  const opened = await checkAlerts(await runAt(2000));                          // +98%: opens
  assert.equal(opened.length, 1);
  assert.deepEqual((await mine()).map((a) => [a.state, a.occurrences]), [['open', 1]]);
  const again = await checkAlerts(await runAt(2100));                           // repeat: same alert, no new announcement
  assert.equal(again.length, 0);
  assert.deepEqual((await mine()).map((a) => [a.state, a.occurrences]), [['open', 2]]);
  await checkAlerts(await runAt(900));                                          // healthy again: resolves
  const [a] = await mine();
  assert.equal(a.state, 'resolved');
  assert.match(a.resolved_note ?? '', /^Recovered in run [0-9a-f]{8}: Response latency p50 is 900 ms\.$/);
  console.log('alerts check ok:', a.resolved_note);
} finally {
  await db.deleteFrom('runs').where('target_id', '=', target.id).execute();
  await db.deleteFrom('agents').where('id', 'in', [tester.id, target.id]).execute();   // alerts go with the target
  await db.updateTable('alert_rules').set({ enabled: rule.enabled }).where('id', '=', rule.id).execute();
  await db.destroy();
}
