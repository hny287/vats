import { db } from '@/lib/server/db';
import { runFromToken } from '@/lib/server/markers';

export const dynamic = 'force-dynamic';
const TOOLS = new Set(['start_case', 'end_case']);
const CASE = /^c\d{1,3}$/;

/**
 * What the tester hears back from a marker. Its model reads this before deciding what to say, so a bare "ok" can leave
 * it with nothing to say after a case switch: tell it to speak, and after end_case which cases are left.
 */
async function next(runId: string, tool: string, caseId: string) {
  if (tool === 'start_case') return `Case ${caseId} started. Speak now: open this case out loud, in character, replying naturally to what the agent just said. Never stay silent.`;
  const run = await db.selectFrom('runs').select('snapshot').where('id', '=', runId).executeTakeFirst();
  const done = new Set((await db.selectFrom('run_events').select('payload').where('run_id', '=', runId).where('kind', '=', 'case_end').execute()).map((e) => String((e.payload as { case?: string }).case)));
  const left = ((run?.snapshot as { cases?: { key: string }[] } | undefined)?.cases ?? []).map((c) => c.key).filter((k) => !done.has(k));
  return left.length
    ? `Case ${caseId} ended. Cases left: ${left.join(', ')}. Call start_case for the next one and speak straight away, as the same caller.`
    : `Case ${caseId} ended. All cases are done: say goodbye and end the call.`;
}

async function record(runId: string, tool: string, caseId: string) {
  const run = await db.selectFrom('runs').select(['started_at', 'status']).where('id', '=', runId).executeTakeFirst();
  if (!run?.started_at || !['connecting', 'live'].includes(run.status)) return false;
  await db.insertInto('run_events').values({ run_id: runId, at_ms: Date.now() - new Date(run.started_at).getTime(), kind: tool === 'start_case' ? 'case_start' : 'case_end', side: 'tester', payload: JSON.stringify({ case: caseId }) }).execute();
  return true;
}

export async function POST(req: Request) {
  const body = await req.json().catch(() => null) as Record<string, unknown> | null;
  if (!body) return Response.json({ error: 'Expected JSON.' }, { status: 400 });

  // Our contract: Authorization: Bearer <run token>, body { tool, case_id }.
  const bearer = req.headers.get('authorization')?.match(/^Bearer (.+)$/)?.[1];
  if (bearer) {
    const runId = runFromToken(bearer);
    if (!runId) return Response.json({ error: 'Bad token.' }, { status: 401 });
    const tool = String(body.tool ?? ''), caseId = String(body.case_id ?? '');
    if (!TOOLS.has(tool) || !CASE.test(caseId)) return Response.json({ error: 'Expected tool start_case|end_case and case_id like c1.' }, { status: 400 });
    const ok = await record(runId, tool, caseId);
    return Response.json({ ok, ...(ok && { next: await next(runId, tool, caseId) }) });
  }

  // ElevenLabs / Telnyx webhook tools: ?tool=start_case|end_case, the run token in ?token= or the body, case_id in the body.
  const u = new URL(req.url);
  const qTool = u.searchParams.get('tool'), qToken = u.searchParams.get('token') ?? (typeof body.token === 'string' ? body.token : null);
  if (qTool && qToken) {
    const runId = runFromToken(qToken);
    if (!runId) return Response.json({ error: 'Bad token.' }, { status: 401 });
    const caseId = String(body.case_id ?? '');
    if (!TOOLS.has(qTool) || !CASE.test(caseId)) return Response.json({ error: 'Expected tool start_case|end_case and case_id like c1.' }, { status: 400 });
    const ok = await record(runId, qTool, caseId);
    return Response.json({ ok, ...(ok && { next: await next(runId, qTool, caseId) }) });
  }

  // Vapi tool calls: { message: { type: 'tool-calls', call: { id }, toolCallList: [{ id, function: { name, arguments } }] } }
  const m = body.message as { type?: string; call?: { id?: string }; toolCallList?: { id: string; function?: { name?: string; arguments?: unknown } }[] } | undefined;
  if (m?.type === 'tool-calls' && m.call?.id) {
    const s = await db.selectFrom('run_sessions').select('run_id').where('remote_session_id', '=', m.call.id).where('side', '=', 'tester').executeTakeFirst();
    const results = [];
    for (const c of m.toolCallList ?? []) {
      const name = c.function?.name ?? '';
      const args = typeof c.function?.arguments === 'string' ? JSON.parse(c.function.arguments) : (c.function?.arguments ?? {});
      const ok = !!s && TOOLS.has(name) && CASE.test(String(args.case_id)) && (await record(s.run_id, name, String(args.case_id)));
      results.push({ toolCallId: c.id, result: ok ? await next(s!.run_id, name, String(args.case_id)) : 'ignored' });
    }
    return Response.json({ results });
  }
  return Response.json({ error: 'Not a marker call.' }, { status: 400 });
}
