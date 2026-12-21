import { Agent } from '@mastra/core/agent';
import { z } from 'zod';
import { traceModelCall } from '@/lib/server/trace';
import type { Turn } from './measure';

const OUT = z.object({
  cases: z.array(z.object({
    key: z.string().describe('The case key, e.g. c1.'),
    reached: z.boolean().describe('false if the conversation never got to this case.'),
    firstTurn: z.number().describe('Number of the first turn that belongs to this case.'),
    lastTurn: z.number().describe('Number of the last turn that belongs to this case.'),
  })),
});

/**
 * Finds case boundaries from the transcript when the tester sent no start_case/end_case markers (fallback D6).
 * Returns segments on the room clock, or null if the model's answer is unusable (the caller then splits evenly).
 */
export async function splitCases(model: unknown, cases: { key: string; title: string; intent: string }[], turns: Turn[], trace?: { runId: string; model: string }): Promise<{ key: string; start: number; end: number }[] | null> {
  const said = turns.filter((t) => t.text);
  if (!said.length || !cases.length) return null;
  const agent = new Agent({
    id: 'vats-case-splitter', name: 'vats-case-splitter', model: model as never,
    instructions: 'You split a test conversation into its test cases. The TESTER works through the cases in order. Assign each case the contiguous range of turns where the tester pursues that case. Cases never reached get reached=false. Greetings before the first case belong to no case. Ranges must not overlap and must follow the case order.',
  });
  const prompt = [
    'CASES (in order):', ...cases.map((c) => `- ${c.key}: ${c.title}. Intent: ${c.intent}`), '',
    'TRANSCRIPT (turn number, seconds, speaker):', ...said.map((t) => `#${t.n} [${(t.start / 1000).toFixed(1)}s] ${t.side.toUpperCase()}: ${t.text.slice(0, 400)}`),
  ].join('\n');
  const t0 = Date.now();
  try {
    const r = await agent.generate(prompt, { structuredOutput: { schema: OUT }, maxSteps: 1, modelSettings: { temperature: 0 } });
    if (trace) await traceModelCall(trace.runId, 'Case splitter', trace.model, prompt, t0, { output: r.object, usage: r.usage });
    const byN = new Map(turns.map((t) => [t.n, t]));
    const segs: { key: string; start: number; end: number }[] = [];
    let last = -Infinity;
    for (const c of (r.object as z.infer<typeof OUT>).cases) {
      if (!c.reached || !cases.some((x) => x.key === c.key)) continue;
      const a = byN.get(Math.round(c.firstTurn)), b = byN.get(Math.round(c.lastTurn));
      if (!a || !b || b.start < a.start || a.start < last) return null; // out of order or invented turns: don't trust it
      segs.push({ key: c.key, start: a.start, end: b.end });
      last = b.end;
    }
    return segs.length ? segs : null;
  } catch (error) {
    if (trace) await traceModelCall(trace.runId, 'Case splitter', trace.model, prompt, t0, { error });
    return null;
  }
}
