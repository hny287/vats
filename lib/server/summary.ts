// The run summary: an overview, strengths, problems and improvements, written by the judge model from the run's
// results (scores, the judge's reasoning, measurements). Not the audio, not the full transcript.
// Written after every run and rescore (worker) and on demand (Regenerate on the run page). Saved as runs.metrics.summary.
import { Agent } from '@mastra/core/agent';
import { sql } from 'kysely';
import { z } from 'zod';
import { db } from '@/lib/server/db';
import { traceModelCall } from '@/lib/server/trace';
import { buildModel, pickLlm } from '@/lib/server/llm';
import { tokenCost } from '@/lib/pricing';
import { setting } from '@/lib/server/settings';

// Lengths are asked for, then trimmed below: a hard limit here throws the whole summary away over one point too many.
const SUMMARY = z.object({
  overview: z.string().describe('3–5 plain sentences: what was tested, how the agent did overall and why, how the call ended. Name the biggest problem. No score numbers beyond the overall one.'),
  wentWell: z.array(z.object({ point: z.string().describe('One short sentence.'), cases: z.array(z.string()).describe('Case keys it applies to, e.g. ["c1"]; empty for the whole call.') })).describe('At most 5.'),
  wentWrong: z.array(z.object({ point: z.string().describe('One short sentence.'), cases: z.array(z.string()) })).describe('At most 6, worst first.'),
  improvements: z.array(z.object({
    change: z.string().describe('A concrete change to the agent (its prompt, settings or flow), imperative, one sentence.'),
    why: z.string().describe('What in this run shows it is needed, with a short quote or number.'),
    cases: z.array(z.string()).describe('Case keys it would fix.'),
    priority: z.enum(['high', 'medium', 'low']),
  })).describe('At most 6, most important first.'),
});
export type RunSummary = z.infer<typeof SUMMARY> & { model: string; at: string; inTok: number; outTok: number; usd: number | null };

const INSTRUCTIONS = [
  'You write the summary of an automated test of a voice agent (the TARGET), for the team that builds it.',
  'You get the test cases, every criterion score with the judge\'s reasoning, and measurements. Scores are 0–100, higher is better.',
  'A case marked "not reached" never happened because the call ended first. A criterion marked "not tested" in a case was not exercised there: it is neither a pass nor a fail.',
  'Be specific and factual: only claim what the results show. Prefer the judge\'s quotes as evidence. Improvements must be changes the team can make to the target agent, not to the test.',
  'The TESTER is part of the test, not the agent under test. When the call went wrong, say which side caused it: e.g. the target pausing mid-answer and the tester cutting into the pause, or the target restarting a sentence because it was cut off. Do not blame the target\'s script for something the tester\'s interruptions caused.',
  'When reply latency is slow and the TARGET\'s own platform timing is given, name the slow step (hearing, deciding the caller finished, model, or voice) and base the improvement on it. Use only the target\'s timing for this; if it is missing, do not guess a step.',
  'Plain language, no jargon, no marketing tone.',
].join('\n');

export async function writeSummary(runId: string): Promise<RunSummary | null> {
  const run = await db.selectFrom('runs').innerJoin('agents as g', 'g.id', 'runs.target_id').innerJoin('scoring_sheets as s', 's.id', 'runs.sheet_id')
    .select(['runs.score', 'runs.status', 'runs.metrics', 'runs.snapshot', 'g.name as target', 's.judge_model_id']).where('runs.id', '=', runId).executeTakeFirst();
  if (!run) return null;
  const pick = await pickLlm(run.judge_model_id);
  if (!pick) return null;
  const m = (run.metrics ?? {}) as Record<string, any>;
  const cases = ((run.snapshot as { cases?: { key: string; title: string; intent: string; expected: string }[] }).cases ?? []);
  const scores = await db.selectFrom('scores').select(['case_key', 'criterion_name', 'value', 'scored', 'reasoning']).where('run_id', '=', runId).orderBy('case_key').orderBy('criterion_name').execute();
  const missed: string[] = m.coverage?.missed ?? [];
  const nudges = Number((await db.selectFrom('run_events').select((e) => e.fn.countAll<number>().as('n')).where('run_id', '=', runId).where('kind', '=', 'nudge').executeTakeFirst())?.n ?? 0);
  const lines = [
    `TARGET: ${run.target}. Overall score ${run.score ?? 'none'} of 100. Status ${run.status}. Call length ${m.minutes ?? '?'} min, ended because: ${m.endReason ?? 'unknown'}.`,
    `Measurements: reply latency p50 ${m.p50 ?? '?'} ms, p90 ${m.p90 ?? '?'} ms; long silences by the target ${m.silences ?? '?'}; talk-overs ${m.talkOvers ?? '?'}; turns ${m.turns ?? '?'}.`,
    ...(() => {
      const pt = (m.platformTimings ?? {}) as Record<string, { platform: string; avg: Record<string, number | null> }>;
      const s = (v: number | null | undefined) => (typeof v === 'number' ? `${(v / 1000).toFixed(2)} s` : '?');
      // The target's timing explains the agent's latency; the tester's is the test caller's own and must never be read as the agent's.
      return Object.entries(pt).sort(([a]) => (a === 'target' ? -1 : 1)).map(([side, p]) => `${side === 'target' ? "The TARGET's (agent under test)" : "The TESTER's (the test caller, NOT the agent; ignore for the agent's latency)"} own platform timing (${p.platform}), average per reply: ${s(p.avg.total)} = hearing ${s(p.avg.transcriber)} + deciding the caller finished ${s(p.avg.endpointing)} + model ${s(p.avg.model)} + voice ${s(p.avg.voice)}.`);
    })(),
    ...(() => {
      const tt = m.turnTaking as { tester: Record<string, number | null>; target: Record<string, number | null>; cutIns: { by: string; over: string; at: number; kind: string; text: string }[]; restarts: { side: string; at: number; text: string }[] } | undefined;
      if (!tt) return [];
      const t = (ms: number) => `${Math.floor(ms / 60000)}:${String(Math.floor((ms % 60000) / 1000)).padStart(2, '0')}`;
      return [
        `Turn-taking: the TARGET paused mid-answer ${tt.target.pauses} times (median ${tt.target.pauseMedianMs ?? '?'} ms), cut in on the tester ${tt.target.cutIns} times, restarted a sentence ${tt.target.restarts} times. The TESTER cut in on the target ${tt.tester.cutIns} times.`,
        ...tt.cutIns.slice(0, 6).map((c) => `  ${t(c.at)} ${c.by.toUpperCase()} cut in ${c.kind === 'over' ? 'over' : 'during a mid-answer pause of'} the ${c.over.toUpperCase()}: "${c.text}"`),
        ...tt.restarts.slice(0, 4).map((r) => `  ${t(r.at)} ${r.side.toUpperCase()} restarted: "${r.text}"`),
      ];
    })(),
    ...(nudges ? [`The TESTER went silent on its own turn ${nudges} time(s) and VATS had to prompt it to answer. That silence is the test caller's fault, not the agent's.`] : []),
    '', 'RUN-LEVEL SCORES:',
    ...scores.filter((s) => !s.case_key).map((s) => `- ${s.criterion_name}: ${s.scored ? s.value : 'not scored'}`),
    '', 'CASES:',
    ...cases.map((c) => [
      `[${c.key}] ${c.title}${missed.includes(c.key) ? ' (NOT REACHED)' : ''}`, `  intent: ${c.intent}`, `  expected: ${c.expected}`,
      ...scores.filter((s) => s.case_key === c.key).map((s) => `  - ${s.criterion_name}: ${s.scored ? s.value : /^Not tested here/.test(s.reasoning) ? 'not tested' : 'not scored'}. ${s.reasoning.slice(0, 400)}`),
    ].join('\n')),
  ].join('\n');
  const agent = new Agent({ id: `vats-summary-${runId}`, name: 'vats-summary', instructions: INSTRUCTIONS, model: buildModel(pick) as never });
  const label = `${pick.provider} · ${pick.model}`, t0 = Date.now();
  const r = await agent.generate(lines, { structuredOutput: { schema: SUMMARY }, maxSteps: 1, modelSettings: { temperature: 0.2 } })
    .catch(async (error) => { await traceModelCall(runId, 'Run summary', label, lines, t0, { error }); throw error; });
  const o = r.object as z.infer<typeof SUMMARY>;
  await traceModelCall(runId, 'Run summary', label, lines, t0, { output: o, usage: r.usage });
  const inTok = Number(r.usage?.inputTokens ?? 0), outTok = Number(r.usage?.outputTokens ?? 0);
  const summary: RunSummary = { ...o, wentWell: o.wentWell.slice(0, 5), wentWrong: o.wentWrong.slice(0, 6), improvements: o.improvements.slice(0, 6), model: label, at: new Date().toISOString(), inTok, outTok, usd: tokenCost(pick.model, inTok, outTok, (await setting('cost')).prices) };
  await db.updateTable('runs').set({ metrics: sql`coalesce(metrics, '{}'::jsonb) || ${JSON.stringify({ summary })}::jsonb` }).where('id', '=', runId).execute();
  return summary;
}
