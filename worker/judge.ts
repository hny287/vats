import { Agent } from '@mastra/core/agent';
import { z } from 'zod';
import { db } from '@/lib/server/db';
import { buildModel, pickLlm } from '@/lib/server/llm';
import type { Judge, JudgeInput, Verdict } from './score';

const VERDICT = z.object({
  applicable: z.boolean().describe('false only when nothing in this stretch of the conversation exercises the criterion at all (for example it checks how the agent refuses something, and nobody asked for it). Then the level is ignored.'),
  level: z.number().int().describe('The rubric level that best fits, exactly one of the listed level numbers.'),
  evidence: z.array(z.string()).max(4).describe('Short verbatim quotes from the transcript that support the level.'),
  reasoning: z.string().describe('One or two sentences explaining the level.'),
  confidence: z.number().min(0).max(1).describe('How sure you are, 0 to 1.'),
});

const INSTRUCTIONS = [
  'You score a voice agent conversation against one criterion with a fixed rubric.',
  'The TARGET is the agent under test. The TESTER is a simulated caller following a test case.',
  'Pick exactly one rubric level. Quote the transcript as evidence. Judge only what is in the transcript.',
  'If nothing in this stretch exercises the criterion at all, set applicable to false: it was not tested here, which is neither a pass nor a fail.',
  'If it is exercised but the transcript does not show enough to judge, set applicable to true, pick the lowest level and give low confidence.',
].join('\n');

function prompt(i: JudgeInput, note?: string) {
  const levels = i.levels.map((l) => `  ${l.level} = ${l.label}${l.description ? `: ${l.description}` : ''}`).join('\n');
  const lines = i.transcript.map((t) => `[${(t.at / 1000).toFixed(1)}s] ${t.side.toUpperCase()}: ${t.text}`).join('\n');
  return [
    `CRITERION: ${i.criterion.name} (${i.criterion.category})`,
    `RUBRIC LEVELS:\n${levels}`,
    i.perTurn ? `Rate every TARGET turn, then report the ${i.criterion.rollup === 'worst' ? 'WORST' : 'AVERAGE (rounded)'} level as "level".` : '',
    i.caseRow ? `TEST CASE ${i.caseRow.key}: ${i.caseRow.title}\nTester intent: ${i.caseRow.intent}\nExpected outcome: ${i.caseRow.expected}` : 'SCOPE: the whole conversation.',
    `TRANSCRIPT:\n${lines}`,
    note ? `REVIEWER NOTE (why a person asked for this run to be scored again):\n${note}\nTake it into account: re-check what it points at. The rubric and the transcript evidence still decide the level; do not change a level the evidence does not support, and say in your reasoning whether the note changed your view.` : '',
  ].filter(Boolean).join('\n\n');
}

export function mastraJudge(model: ReturnType<typeof buildModel>, label: string, runId: string, note?: string): Judge {
  const agent = new Agent({ id: `vats-judge-${runId}`, name: 'vats-judge', instructions: INSTRUCTIONS, model: model as never });
  return {
    id: label,
    async judge(i) {
      const t0 = Date.now();
      try {
        const r = await agent.generate(prompt(i, note), { structuredOutput: { schema: VERDICT }, maxSteps: 1, modelSettings: { temperature: 0 } });
        const v = r.object as Verdict;
        await db.insertInto('run_events').values({ run_id: runId, at_ms: 0, kind: 'judge_call', side: null, payload: JSON.stringify({ criterion: i.criterion.name, case: i.caseRow?.key ?? null, ms: Date.now() - t0, model: label, level: v.level, confidence: v.confidence, inputTokens: r.usage?.inputTokens ?? null, outputTokens: r.usage?.outputTokens ?? null, prompt: prompt(i).slice(0, 12000), output: v }) }).execute();
        return v;
      } catch (e) {
        await db.insertInto('run_events').values({ run_id: runId, at_ms: 0, kind: 'judge_call', side: null, payload: JSON.stringify({ criterion: i.criterion.name, case: i.caseRow?.key ?? null, ms: Date.now() - t0, model: label, error: (e as Error).message.slice(0, 300), prompt: prompt(i).slice(0, 12000) }) }).execute();
        return null;
      }
    },
  };
}

/** The judge for a run: the sheet's chosen LLM, else the highest-priority enabled one. Null when none is configured. */
export async function judgeFromConfig(runId: string, note?: string): Promise<Judge | null> {
  const run = await db.selectFrom('runs').innerJoin('scoring_sheets as s', 's.id', 'runs.sheet_id').select(['s.judge_model_id']).where('runs.id', '=', runId).executeTakeFirst();
  const pick = await pickLlm(run?.judge_model_id);
  if (!pick) return null;
  try { return mastraJudge(buildModel(pick), `${pick.provider} · ${pick.model}`, runId, note); }
  catch (e) { console.error('judge unavailable:', (e as Error).message); return null; }
}
