import { db } from '@/lib/server/db';
import { requirePage } from '@/lib/server/auth';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { PageHeader } from '@/components/vats/page-header';
import { DeleteButton } from '@/components/vats/delete-agent';
import { StatusBadge } from '@/components/vats/bits';
import { LiveView } from '@/components/vats/live-view';
import { RunReport } from '@/components/vats/run-report';
import { AutoRefresh } from '@/components/vats/auto-refresh';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Progress } from '@/components/ui/progress';
import { AlertTriangle, RotateCcw } from 'lucide-react';
import { getAgent, getRun, getRunDetail, getSuite, listRescores } from '@/lib/server/repo';
import { RescoreButton } from '@/components/vats/rescore';

export const dynamic = 'force-dynamic';

export default async function RunPage({ params }: { params: Promise<{ id: string }> }) {
  await requirePage('run', 'read');
  const { id } = await params;
  const r = await getRun(id);
  if (!r) notFound();
  const [t0, g0, s0] = await Promise.all([getAgent(r.tester), getAgent(r.target), getSuite(r.suite)]);
  const t = t0 ?? { name: 'Deleted tester' }, g = g0 ?? { name: 'Deleted target' }, s = s0 ?? { name: 'Deleted suite', cases: [] };
  const crumb = <span>{r.onlyCase && r.batchId ? <Link href={`/batches/${r.batchId}`} className="hover:underline">Batch</Link> : <Link href="/runs" className="hover:underline">Runs</Link>} / <span className="font-mono">{r.id.slice(0, 8)}</span></span>;
  const title = `${t.name} → ${g.name}`;
  const desc = `${s.name} · ${r.onlyCase ? `case ${r.onlyCase.key}: ${r.onlyCase.title}` : `${s.cases.length} cases`} · started ${r.started} · target ${r.version}${r.phoneLine ? ' · phone-line audio' : ''}`;
  const finished = ['done', 'stopped', 'error'].includes(r.status);
  const d = finished ? await getRunDetail(r.id).catch(() => null) : null;
  const rescores = finished ? await listRescores(r.id) : [];
  const scorable = !!d && d.turns.length > 0;
  // What the tester was told about the target for this run (Run test → "Tell the tester about the target"), frozen when queued.
  const snap = ((await db.selectFrom('runs').select('snapshot').where('id', '=', r.id).executeTakeFirst())?.snapshot ?? {}) as { targetBrief?: string; brief?: string };

  return (
    <>
      <PageHeader crumb={crumb} title={title} description={desc} actions={<><StatusBadge status={r.status} coverage={r.coverage} />{scorable && <RescoreButton runId={r.id} busy={rescores.some((x) => x.status === 'queued' || x.status === 'running')} />}{finished && <DeleteButton kind="run" id={r.id} name={`run ${r.id.slice(0, 8)}`} />}</>} />
      <div className="p-4 md:p-8">
        {r.status === 'queued' && (
          <Card className="max-w-2xl">
            <CardHeader><CardTitle>Queued</CardTitle></CardHeader>
            <CardContent className="grid gap-3 text-sm">
              {r.waiting && <p className="font-medium">{r.waiting}</p>}
              <p>The run is saved with its inputs frozen: {r.onlyCase ? `case ${r.onlyCase.key}` : `${s.cases.length} cases`}, the scoring sheet and target version {r.version}.</p>
              <p className="text-muted-foreground">It starts when the run worker is connected. The worker opens the LiveKit room, starts both platform sessions and records each side. The page switches to the live view as soon as the worker picks it up.</p>
              <Progress value={5} />
              <AutoRefresh />
            </CardContent>
          </Card>
        )}
        {['preparing', 'connecting', 'live', 'collecting', 'scoring'].includes(r.status) && <LiveView run={r} />}
        {r.status === 'error' && (
          <div className="mb-6 grid max-w-3xl gap-3">
            <Alert variant="destructive"><AlertTriangle /><AlertTitle>{scorable ? 'The run ended with an error' : 'The run failed before the conversation'}</AlertTitle><AlertDescription className="break-words">{r.error ?? 'No error message was recorded.'}</AlertDescription></Alert>
            {!scorable && <div className="flex gap-2"><Button asChild><Link href={`/run?suite=${r.suite}&sheet=${r.sheet}`}><RotateCcw /> Run again</Link></Button><Button variant="outline" asChild><Link href="/platforms">Check platform connections</Link></Button></div>}
          </div>
        )}
        <div className="grid gap-6">
          {d && (r.status !== 'error' || scorable) && <RunReport run={r} d={d} rescores={rescores} brief={snap.brief ? { mode: snap.brief, text: snap.targetBrief ?? '' } : undefined} />}
        </div>
      </div>
    </>
  );
}
