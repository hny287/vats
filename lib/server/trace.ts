import { db } from '@/lib/server/db';

/**
 * Records one model call that is not a judgment (run summary, case splitter) for the Traces page, whether it worked or
 * not. Judge calls have their own kind ('judge_call'), which scoring stats and cost read.
 */
export async function traceModelCall(runId: string, name: string, model: string, prompt: string, t0: number, r: { output?: unknown; usage?: { inputTokens?: number; outputTokens?: number }; error?: unknown }) {
  await db.insertInto('run_events').values({ run_id: runId, at_ms: 0, kind: 'model_call', side: null, payload: JSON.stringify({
    criterion: name, case: null, ms: Date.now() - t0, model, inputTokens: r.usage?.inputTokens ?? null, outputTokens: r.usage?.outputTokens ?? null, prompt: prompt.slice(0, 12000),
    ...(r.error ? { error: String((r.error as Error).message ?? r.error).slice(0, 300) } : { output: r.output }),
  }) }).execute().catch((e) => console.error('trace not saved:', (e as Error).message));
}
