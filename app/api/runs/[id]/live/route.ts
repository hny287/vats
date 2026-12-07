import { db } from '@/lib/server/db';
import { can, currentUser } from '@/lib/server/auth';

export const dynamic = 'force-dynamic';

export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }) {
  if (!can(await currentUser(), 'run', 'read')) return Response.json({ error: 'Not signed in.' }, { status: 401 });
  const { id } = await params;
  const run = await db.selectFrom('runs').select(['status', 'started_at', 'snapshot', 'score', 'stop_requested_at']).where('id', '=', id).executeTakeFirst();
  if (!run) return Response.json({ error: 'No such run.' }, { status: 404 });
  const [events, sessions] = await Promise.all([
    db.selectFrom('run_events').select(['at_ms', 'kind', 'side', 'payload']).where('run_id', '=', id).where('kind', 'in', ['speech_start', 'speech_stop', 'case_start', 'case_end']).orderBy('at_ms').execute(),
    db.selectFrom('run_sessions').select(['side', 'platform', 'transport', 'joined', 'remote_session_id', 'started_at']).where('run_id', '=', id).execute(),
  ]);
  const elapsed = run.started_at ? Date.now() - new Date(run.started_at).getTime() : 0;
  const speaking: Record<string, boolean> = { tester: false, target: false };
  const lastStop: Record<string, number> = {};
  const latencies: number[] = [];
  let talkOvers = 0, awaitingReply = false;
  for (const e of events) {
    if (e.kind === 'speech_start' && e.side) {
      if (e.side === 'target' && speaking.tester) talkOvers++;
      // Only the first target speech after the tester stops is a response; pauses inside one answer are not.
      if (e.side === 'target' && !speaking.tester && awaitingReply && lastStop.tester !== undefined) latencies.push(e.at_ms - lastStop.tester);
      if (e.side === 'target') awaitingReply = false;
      speaking[e.side] = true;
    }
    if (e.kind === 'speech_stop' && e.side) { speaking[e.side] = false; lastStop[e.side] = e.at_ms; if (e.side === 'tester') awaitingReply = true; }
  }
  const starts = events.filter((e) => e.kind === 'case_start').map((e) => String((e.payload as { case?: string }).case));
  const ends = events.filter((e) => e.kind === 'case_end').map((e) => String((e.payload as { case?: string }).case));
  // Speech segments per side (end null while still speaking) and case markers, for the live timeline.
  const segments: { side: string; start: number; end: number | null }[] = [];
  const open: Record<string, { side: string; start: number; end: number | null }> = {};
  for (const e of events) {
    if (!e.side || (e.kind !== 'speech_start' && e.kind !== 'speech_stop')) continue;
    if (e.kind === 'speech_start' && !open[e.side]) { open[e.side] = { side: e.side, start: e.at_ms, end: null }; segments.push(open[e.side]); }
    if (e.kind === 'speech_stop' && open[e.side]) { open[e.side].end = e.at_ms; delete open[e.side]; }
  }
  const marks = events.filter((e) => e.kind === 'case_start' || e.kind === 'case_end').map((e) => ({ at: e.at_ms, kind: e.kind, case: String((e.payload as { case?: string }).case) }));
  const sorted = [...latencies].sort((a, b) => a - b);
  return Response.json({
    status: run.status, stopping: !!run.stop_requested_at, score: run.score, elapsed, speaking, talkOvers,
    p50: sorted.length ? sorted[Math.floor(sorted.length / 2)] : null, lastLatency: latencies.at(-1) ?? null, responses: latencies.length,
    currentCase: starts.filter((c) => !ends.includes(c)).at(-1) ?? null, doneCases: ends, markers: starts.length + ends.length,
    cases: ((run.snapshot as { cases?: { key: string; title: string }[] }).cases ?? []).map((c) => ({ key: c.key, title: c.title })),
    sessions, segments: segments.slice(-120), marks,
    feed: events.slice(-14).reverse().map((e) => ({ at: e.at_ms, kind: e.kind, side: e.side, case: (e.payload as { case?: string }).case ?? null })),
  });
}
