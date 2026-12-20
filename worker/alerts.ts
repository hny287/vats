import { sql } from 'kysely';
import { db } from '@/lib/server/db';
import { setting } from '@/lib/server/settings';

type Severity = 'high' | 'medium' | 'low';
/**
 * A rule's condition. One of:
 *   { metric: 'criterion', drop, criterion? }  a criterion (or any) drops `drop` points below its 7-day average
 *   { metric: 'score', drop }                  the overall score drops `drop` points below its 7-day average
 *   { metric: 'p50', risePct }                 latency p50 rises `risePct` % above its 7-day average
 *   { metric: 'talkOvers', above }             more than `above` talk-overs in one run
 *   { category }                               a criterion in this category scores below its top level
 *   { errorsInRow }                            this many failed runs in a row
 */
type Condition = { metric?: string; drop?: number; criterion?: string; risePct?: number; above?: number; category?: string; errorsInRow?: number };
type Rule = { id: string; name: string; condition: Condition; enabled: boolean; severity: Severity; target_id: string | null };
type Hit = { metric: string; title: string; detail: string; before: string; after: string };
export type Raised = { title: string; detail: string; severity: Severity; metric: string };

const avg = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / xs.length;

/**
 * After a run is scored, checks every enabled rule against the same target's previous 7 days. Per rule and metric:
 * a new problem opens an alert, a repeat updates the open one (seen N times, latest run), and a metric that was checked
 * and is healthy again resolves its open alert. Returns only newly opened alerts (they are the ones announced).
 */
export async function checkAlerts(runId: string): Promise<Raised[]> {
  const run = await db.selectFrom('runs').selectAll().where('id', '=', runId).executeTakeFirst();
  // One call per case: a single case's score says nothing against full-suite runs, in either direction.
  if (!run || (run.snapshot as { split?: boolean }).split) return [];
  const rules = ((await db.selectFrom('alert_rules').selectAll().where('enabled', '=', true).execute()) as unknown as Rule[])
    .filter((r) => !r.target_id || r.target_id === run.target_id);
  if (!rules.length) return [];
  // Settings → Scoring: how far back the baseline reaches.
  const since = new Date(new Date(run.created_at).getTime() - (await setting('scoring')).baselineDays * 86_400_000).toISOString();
  const prior = await db.selectFrom('runs').select(['id', 'metrics', 'status', 'score']).where('target_id', '=', run.target_id).where('id', '<>', runId).where('created_at', '>=', since as never).where('created_at', '<', run.created_at as never).where(sql<boolean>`snapshot->>'split' is null`).orderBy('created_at', 'desc').execute();
  const scored = prior.filter((p) => p.score !== null);
  const runLevel = async (ids: string[]) => ids.length ? db.selectFrom('scores').select(['run_id', 'criterion_name', 'value']).where('run_id', 'in', ids).where('case_key', 'is', null).where('scored', '=', true).execute() : [];
  const [mine, before] = await Promise.all([runLevel([runId]), runLevel(scored.map((p) => p.id))]);
  const criteria = ((run.snapshot as { criteria?: { name: string; category: string }[] }).criteria) ?? [];
  const m = (run.metrics ?? {}) as Record<string, number | null>;
  const short = runId.slice(0, 8);

  const evaluate = (c: Condition): { checked: Set<string>; hits: Hit[] } => {
    const checked = new Set<string>(), hits: Hit[] = [];
    if (c.metric === 'criterion' && typeof c.drop === 'number') {
      for (const now of mine.filter((x) => !c.criterion || x.criterion_name === c.criterion)) {
        const prev = before.filter((b) => b.criterion_name === now.criterion_name).map((b) => b.value!);
        if (prev.length < 2 || now.value === null) continue;
        checked.add(now.criterion_name);
        const a = avg(prev);
        if (a - now.value >= c.drop) hits.push({ metric: now.criterion_name, title: `${now.criterion_name} dropped`, detail: `Scored ${now.value}, down from a 7-day average of ${Math.round(a)} over ${prev.length} runs.`, before: String(Math.round(a)), after: String(now.value) });
      }
    }
    if (c.metric === 'score' && typeof c.drop === 'number' && run.score !== null) {
      const prev = scored.map((p) => p.score!).filter((x) => typeof x === 'number');
      if (prev.length >= 2) {
        checked.add('Overall score');
        const a = avg(prev);
        if (a - run.score >= c.drop) hits.push({ metric: 'Overall score', title: 'Overall score dropped', detail: `Scored ${run.score}, down from a 7-day average of ${Math.round(a)}.`, before: String(Math.round(a)), after: String(run.score) });
      }
    }
    if (c.metric === 'p50' && typeof c.risePct === 'number' && typeof m.p50 === 'number') {
      const prev = scored.map((p) => (p.metrics as Record<string, number | null>).p50).filter((x): x is number => typeof x === 'number');
      if (prev.length >= 2) {
        checked.add('Response latency p50');
        const a = avg(prev);
        if (m.p50 > a * (1 + c.risePct / 100)) hits.push({ metric: 'Response latency p50', title: 'Response latency rose', detail: `p50 ${m.p50} ms against a 7-day average of ${Math.round(a)} ms.`, before: `${Math.round(a)} ms`, after: `${m.p50} ms` });
      }
    }
    if (c.metric === 'talkOvers' && typeof c.above === 'number' && typeof m.talkOvers === 'number') {
      checked.add('Talk-overs');
      if (m.talkOvers > c.above) hits.push({ metric: 'Talk-overs', title: 'Too many talk-overs', detail: `The target talked over the caller ${m.talkOvers} times in one run (limit ${c.above}).`, before: `≤ ${c.above}`, after: String(m.talkOvers) });
    }
    if (c.category) {
      for (const cr of criteria.filter((x) => x.category === c.category)) {
        const now = mine.find((x) => x.criterion_name === cr.name);
        if (!now || now.value === null) continue;
        checked.add(cr.name);
        if (now.value < 100) hits.push({ metric: cr.name, title: `${cr.name} failed`, detail: `A ${c.category} criterion scored below its top level in this run.`, before: '100', after: String(now.value) });
      }
    }
    if (typeof c.errorsInRow === 'number') {
      checked.add('Run status');
      const streak = [run, ...prior].slice(0, c.errorsInRow);
      if (run.status === 'error' && streak.length >= c.errorsInRow && streak.every((r) => r.status === 'error')) hits.push({ metric: 'Run status', title: 'Runs keep failing', detail: `The last ${c.errorsInRow} runs against this target failed: ${run.error ?? 'unknown error'}.`, before: 'ok', after: 'error' });
    }
    return { checked, hits };
  };

  const opened: Raised[] = [];
  const now = new Date().toISOString();
  for (const rule of rules) {
    const { checked, hits } = evaluate(rule.condition ?? {});
    const open = await db.selectFrom('alerts').selectAll().where('rule_id', '=', rule.id).where('target_id', '=', run.target_id).where('state', '<>', 'resolved').execute();
    for (const h of hits) {
      const same = open.find((a) => a.metric === h.metric);
      if (same) {
        await db.updateTable('alerts').set({ run_id: runId, after: h.after, before: h.before, detail: h.detail, severity: rule.severity, occurrences: same.occurrences + 1, last_seen_at: now }).where('id', '=', same.id).execute();
      } else {
        await db.insertInto('alerts').values({ rule_id: rule.id, target_id: run.target_id, run_id: runId, severity: rule.severity, title: h.title, detail: h.detail, metric: h.metric, before: h.before, after: h.after, since: run.target_version ? `target ${run.target_version}` : '', state: 'open', last_seen_at: now }).execute();
        opened.push({ title: h.title, detail: h.detail, severity: rule.severity, metric: h.metric });
      }
    }
    // Checked this time and healthy again: the problem is over.
    for (const a of open.filter((x) => checked.has(x.metric) && !hits.some((h) => h.metric === x.metric))) {
      const value = a.metric === 'Response latency p50' ? `${m.p50} ms` : a.metric === 'Talk-overs' ? String(m.talkOvers) : a.metric === 'Overall score' ? String(run.score) : a.metric === 'Run status' ? run.status : String(mine.find((x) => x.criterion_name === a.metric)?.value ?? '');
      await db.updateTable('alerts').set({ state: 'resolved', resolved_note: `Recovered in run ${short}: ${a.metric} is ${value}.` }).where('id', '=', a.id).execute();
    }
  }
  return opened;
}

/** Judgments the judge was unsure about go to the human review queue on Insights. */
export async function queueReviews(runId: string, threshold?: number) {
  threshold ??= (await setting('scoring')).reviewBelow; // Settings → Scoring
  const low = await db.selectFrom('scores').select(['case_key', 'criterion_name', 'level', 'max_level', 'confidence', 'reasoning']).where('run_id', '=', runId).where('scored', '=', true).where('confidence', 'is not', null).where('case_key', 'is not', null).execute();
  const rows = low.filter((s) => Number(s.confidence) < threshold && Number(s.confidence) < 1);
  if (rows.length) await db.insertInto('reviews').values(rows.map((s) => ({ run_id: runId, case_key: s.case_key, criterion_name: s.criterion_name, level: `${s.level} of ${s.max_level}`, confidence: String(s.confidence), why: s.reasoning.slice(0, 500) }))).execute();
  return rows.length;
}

