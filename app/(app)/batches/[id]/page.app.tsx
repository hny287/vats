import { requirePage } from '@/lib/server/auth';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { PageHeader } from '@/components/vats/page-header';
import { AutoRefresh } from '@/components/vats/auto-refresh';
import { DeleteButton } from '@/components/vats/delete-agent';
import { ScoreNumber, StatusBadge } from '@/components/vats/bits';
import { BarsChart } from '@/components/vats/charts';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { StopBatchButton } from '@/components/vats/stop-batch';
import { averageScore } from '@/lib/call-plan';
import { critNames, critVal } from '@/lib/data';
import { getAgent, getSheet, getSuite, listAgents, listBatches, listRuns } from '@/lib/server/repo';

export const dynamic = 'force-dynamic';

export default async function BatchPage({ params }: { params: Promise<{ id: string }> }) {
  await requirePage('batch', 'read');
  const { id } = await params;
  const [batches, ALL_RUNS, agents] = await Promise.all([listBatches(), listRuns(), listAgents()]);
  const b = batches.find((x) => x.id === id);
  if (!b) notFound();
  const targetName = (t: string) => agents.find((a) => a.id === t)?.name ?? t;
  const [tester, suiteRow, sheetRow] = await Promise.all([getAgent(b.tester), getSuite(b.suite), getSheet(b.sheet)]);
  const agent = () => tester ?? { name: 'Deleted tester' }, suite = () => suiteRow ?? { name: 'Deleted suite' }, sheet = () => sheetRow ?? { name: 'Deleted sheet' };
  const batchRuns = ALL_RUNS.filter((r) => r.batchId === b.id);
  const runs = b.targets.map((t) => ({ t, run: batchRuns.find((r) => r.target === t && r.score !== undefined) ?? batchRuns.find((r) => r.target === t)! }));
  const chart = critNames(runs.map((x) => x.run).filter(Boolean)).map((c) => ({ criterion: c.split(' (')[0], ...Object.fromEntries(runs.map(({ t, run }) => [t, run ? critVal(run, c) : null])) }));
  // One target: every call gets a row (one per case, or per repeat), in suite order.
  const calls = b.targets.length === 1 ? [...batchRuns].sort((x, y) => (x.onlyCase?.key ?? '').localeCompare(y.onlyCase?.key ?? '', undefined, { numeric: true }) || x.ts - y.ts) : [];
  const failed = calls.filter((r) => r.status === 'error').length, avg = averageScore(calls);
  const ended = (r: (typeof calls)[number]) => ['done', 'stopped', 'error'].includes(r.status);
  const colors = ['var(--chart-1)', 'var(--chart-2)', 'var(--chart-3)'];
  return (
    <>
      <PageHeader crumb={<span><Link href="/batches" className="hover:underline">Batches</Link> / {b.name}</span>} title={b.name} description={`${agent().name} · ${suite().name} · ${sheet().name} · started ${b.created}`} actions={<><Badge>{b.done} of {b.total} done</Badge>{b.status === 'running' ? <StopBatchButton id={b.id} /> : <DeleteButton kind="batch" id={b.id} name={b.name} />}</>} />
      {b.status === 'running' && <AutoRefresh ms={5000} />}
      <div className="grid gap-6 p-4 md:p-8">
        {calls.length > 0 && (
          <Card className="pb-0">
            <CardHeader>
              <CardTitle className="flex items-baseline justify-between gap-4"><span>{b.perCase ? 'Calls, one per case' : 'Calls'}</span><span className="text-3xl"><ScoreNumber value={avg ?? undefined} /></span></CardTitle>
              <CardDescription>{targetName(b.targets[0])} · average of the scored calls · up to {b.concurrency} at once{failed ? ` · ${failed} failed and not counted` : ''}</CardDescription>
            </CardHeader>
            <Table>
              <TableHeader><TableRow>{b.perCase && <TableHead>Case</TableHead>}<TableHead>Call</TableHead><TableHead>Status</TableHead><TableHead className="text-right">Length</TableHead><TableHead className="text-right">p50</TableHead><TableHead className="text-right">Cost</TableHead><TableHead className="text-right">Score</TableHead></TableRow></TableHeader>
              <TableBody>
                {calls.map((r) => (
                  <TableRow key={r.id}>
                    {b.perCase && <TableCell className="font-medium whitespace-normal"><span className="mr-2 font-mono text-xs text-primary">{r.onlyCase?.key}</span>{r.onlyCase?.title}{r.error && <span className="block text-xs font-normal text-destructive">{r.error}</span>}{r.waiting && <span className="block text-xs font-normal text-muted-foreground">{r.waiting}</span>}</TableCell>}
                    <TableCell className="font-mono"><Link href={`/runs/${r.id}`} className="text-primary hover:underline">{r.id.slice(0, 8)}</Link></TableCell>
                    <TableCell><StatusBadge status={r.status} /></TableCell>
                    <TableCell className="text-right tabular-nums">{ended(r) ? r.duration : '—'}</TableCell>
                    <TableCell className="text-right font-mono text-xs tabular-nums">{ended(r) && r.p50 ? `${r.p50} ms` : '—'}</TableCell>
                    <TableCell className="text-right tabular-nums">{ended(r) ? `$${r.cost.toFixed(2)}` : '—'}</TableCell>
                    <TableCell className="text-right text-lg"><ScoreNumber value={r.status === 'error' ? undefined : r.score} /></TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </Card>
        )}
        {calls.length === 0 && <><Card>
          <CardHeader><CardTitle>Criteria by target</CardTitle><CardDescription>Same tester, suite and sheet, so differences come from the targets.</CardDescription></CardHeader>
          <CardContent><BarsChart data={chart} x="criterion" className="h-[280px]" series={runs.map(({ t }, i) => ({ key: t, label: targetName(t), color: colors[i] }))} /></CardContent>
        </Card>
        <Card className="py-0">
          <Table>
            <TableHeader><TableRow><TableHead>Target</TableHead><TableHead>Run</TableHead><TableHead>Status</TableHead><TableHead className="text-right">p50</TableHead><TableHead className="text-right">Talk-overs</TableHead><TableHead className="text-right">Cost</TableHead><TableHead className="text-right">Score</TableHead></TableRow></TableHeader>
            <TableBody>
              {runs.map(({ t, run }) => {
                const pending = b.scores[t] === null;
                return (
                  <TableRow key={t}>
                    <TableCell className="font-medium">{targetName(t)}</TableCell>
                    <TableCell className="font-mono">{pending ? '—' : <Link href={`/runs/${run.id}`} className="hover:underline">{run.id.slice(0, 8)}</Link>}</TableCell>
                    <TableCell><StatusBadge status={pending ? 'live' : 'done'} /></TableCell>
                    <TableCell className="text-right font-mono text-xs tabular-nums">{pending ? '—' : `${run.p50} ms`}</TableCell>
                    <TableCell className="text-right tabular-nums">{pending ? '—' : run.talkOvers}</TableCell>
                    <TableCell className="text-right tabular-nums">{pending ? '—' : `$${run.cost.toFixed(2)}`}</TableCell>
                    <TableCell className="text-right text-lg"><ScoreNumber value={b.scores[t] ?? undefined} /></TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </Card></>}
      </div>
    </>
  );
}
