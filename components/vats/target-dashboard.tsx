'use client';

import Link from 'next/link';
import { RefreshCw } from 'lucide-react';
import { ScoreNumber, StatusBadge } from '@/components/vats/bits';
import { BarsChart, TrendChart } from '@/components/vats/charts';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { cn } from '@/lib/utils';
import { platform, type Agent } from '@/lib/mock';
import { caseMatrix, critNames, critVal, daily, dayLabel, kpis } from '@/lib/data';
import { stability } from '@/lib/insights';
import { useData } from '@/components/vats/data-context';
import { refetchAgent } from '@/lib/server/actions';
import { AgentConfig } from '@/components/vats/agent-config';
import { useRouter } from 'next/navigation';
import { toast } from 'sonner';

const cell = (v: number) => (v >= 85 ? 'bg-ok/80 text-white' : v >= 70 ? 'bg-ok/35' : v >= 50 ? 'bg-warn/40' : 'bg-destructive/70 text-white');

export function TargetDashboard({ a, config }: { a: Agent; config: Record<string, unknown> }) {
  const router = useRouter();
  const refetch = async () => { const r = await refetchAgent(a.id); if (r.ok) { toast(String(r.data)); router.refresh(); } else toast.error(r.error); };
  const { runs: allRuns, suites, alerts: ALERTS, versions: VERSIONS } = useData();
  const runs = allRuns.filter((r) => r.target === a.id);
  const done = runs.filter((r) => r.score !== undefined);
  const d = daily(a.id, allRuns).map((x) => ({ ...x }));
  const vers = VERSIONS.filter((v) => v.target === a.id);
  // For the criteria chart: recorded versions plus any version runs were made on (v1 has no change record).
  const chartVers = [...new Set([...vers.map((v) => v.v), ...done.map((r) => r.version)])].sort();
  const refs = vers.filter((v) => v.diff.length).map((v) => ({ x: dayLabel(v.ts), label: v.v }));
  const crit = critNames(done).map((c) => ({ criterion: c, ...Object.fromEntries(chartVers.map((v) => { const vs = done.filter((r) => r.version === v).map((r) => critVal(r, c)).filter((x): x is number => x !== null); return [v, vs.length ? Math.round(vs.reduce((a, b) => a + b, 0) / vs.length) : null]; })) }));
  const { now, prev } = kpis(a.id, allRuns);
  const m = caseMatrix(a.id, allRuns, suites);
  const alerts = ALERTS.filter((x) => x.target === a.id && x.state !== 'resolved');

  if (!a.reachable) {
    return <Alert variant="destructive"><AlertTitle>Not fetched yet</AlertTitle><AlertDescription>Test the {platform(a.platform).label} connection, then refetch this agent before running tests against it.</AlertDescription></Alert>;
  }

  return (
    <Tabs defaultValue="overview">
      <TabsList className="h-auto max-w-full flex-wrap justify-start"><TabsTrigger value="overview">Overview</TabsTrigger><TabsTrigger value="cases">Cases</TabsTrigger><TabsTrigger value="stability">Stability</TabsTrigger><TabsTrigger value="versions">Versions {vers.length}</TabsTrigger><TabsTrigger value="runs">Runs {runs.length}</TabsTrigger><TabsTrigger value="config">Config</TabsTrigger></TabsList>

      <TabsContent value="overview" className="mt-4 grid gap-6">
        {alerts.map((x) => <Alert key={x.id} variant={x.severity === 'high' ? 'destructive' : 'default'}><AlertTitle>{x.title}</AlertTitle><AlertDescription>{x.detail} {x.metric}: {x.before} → {x.after}. <Link href="/alerts" className="underline">Regressions</Link></AlertDescription></Alert>)}
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-5">
          {[['Runs, 7 days', now.runs, now.runs - prev.runs, ''], ['Average score', now.score, now.score - prev.score, ''], ['Outcomes met', `${now.pass}%`, now.pass - prev.pass, ''], ['Latency p50', `${now.p50} ms`, prev.p50 - now.p50, 'lower is better'], ['Talk-overs per run', now.talkOvers, Math.round((prev.talkOvers - now.talkOvers) * 10) / 10, 'lower is better']].map(([k, v, dlt, h]) => (
            <Card key={k as string} className="gap-1 py-4"><CardContent className="grid gap-1"><span className="text-xs text-muted-foreground">{k}</span><span className="font-heading text-2xl font-light tabular-nums">{v}</span><span className={cn('text-xs', (dlt as number) > 0 ? 'text-ok' : (dlt as number) < 0 ? 'text-destructive' : 'text-muted-foreground')}>{(dlt as number) > 0 ? '▲' : (dlt as number) < 0 ? '▼' : '•'} {Math.abs(dlt as number)} vs previous week {h && `· ${h}`}</span></CardContent></Card>
          ))}
        </div>
        <div className="grid gap-6 xl:grid-cols-2">
          <Card><CardHeader><CardTitle>Score</CardTitle><CardDescription>Daily average. Dashed lines are new versions.</CardDescription></CardHeader><CardContent><TrendChart data={d} x="day" domain={[40, 100]} refs={refs} series={[{ key: 'score', label: 'Score', color: 'var(--chart-1)' }]} /></CardContent></Card>
          <Card><CardHeader><CardTitle>Latency p50</CardTitle><CardDescription>Milliseconds, measured in our room.</CardDescription></CardHeader><CardContent><TrendChart data={d} x="day" refs={refs} series={[{ key: 'p50', label: 'p50 (ms)', color: 'var(--chart-2)' }]} /></CardContent></Card>
        </div>
        <Card><CardHeader><CardTitle>Criteria by version</CardTitle><CardDescription>Average score of every criterion under each version of the target.</CardDescription></CardHeader><CardContent><BarsChart className="h-[280px]" data={crit} x="criterion" series={chartVers.map((v, i) => ({ key: v, label: v, color: ['var(--chart-1)', 'var(--chart-2)', 'var(--chart-3)'][i % 3] }))} /></CardContent></Card>
      </TabsContent>

      <TabsContent value="cases" className="mt-4">
        <Card>
          <CardHeader><CardTitle>Case results over the last {m.runs.length} runs</CardTitle><CardDescription>Each cell is that case&apos;s score in that run. Hover for details.</CardDescription></CardHeader>
          <CardContent className="overflow-x-auto">
            <table className="w-full min-w-[640px] border-separate border-spacing-1 text-xs">
              <thead><tr><th className="text-left font-medium text-muted-foreground">Case</th>{m.runs.map((r) => <th key={r.id} className="font-mono font-normal text-muted-foreground"><Link href={`/runs/${r.id}`} className="hover:underline">{r.id.slice(0, 8)}</Link><div>{r.version}</div></th>)}</tr></thead>
              <tbody>
                {m.rows.map((row) => (
                  <tr key={row.case.id}>
                    <td className="max-w-48 truncate pr-2 text-sm"><span className="font-mono text-xs text-muted-foreground">{row.case.id}</span> {row.case.title}</td>
                    {row.cells.map((v, i) => (
                      <td key={i}>
                        <Tooltip><TooltipTrigger asChild><div className={cn('grid h-8 min-w-10 place-items-center rounded font-medium tabular-nums', cell(v))}>{v}</div></TooltipTrigger><TooltipContent>{row.case.title} · run {m.runs[i].id} ({m.runs[i].version}) · {v}</TooltipContent></Tooltip>
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </CardContent>
        </Card>
      </TabsContent>

      <TabsContent value="versions" className="mt-4 grid gap-4">
        <div className="flex justify-end"><Button variant="outline" size="sm" onClick={refetch}><RefreshCw /> Check {platform(a.platform).label} for changes</Button></div>
        {[...vers].reverse().map((v, i, arr) => {
          const vr = done.filter((r) => r.version === v.v);
          const avg = vr.length ? Math.round(vr.reduce((x, r) => x + (r.score ?? 0), 0) / vr.length) : undefined;
          const older = arr[i + 1];
          const a1 = older && done.find((r) => r.version === older.v), b1 = vr[0];
          return (
            <Card key={v.v}>
              <CardHeader className="flex flex-row flex-wrap items-start justify-between gap-3">
                <div className="grid gap-1"><CardTitle className="flex items-center gap-2"><span className="font-mono">{v.v}</span>{i === 0 && <Badge>current</Badge>}</CardTitle><CardDescription>{v.note} · detected {dayLabel(v.ts)} · {vr.length} runs</CardDescription></div>
                <div className="flex items-center gap-3"><span className="text-sm text-muted-foreground">avg</span><ScoreNumber value={avg} className="text-2xl" />{a1 && b1 && <Button size="sm" variant="outline" asChild><Link href={`/compare?a=${a1.id}&b=${b1.id}`}>Compare with {older.v}</Link></Button>}</div>
              </CardHeader>
              {v.diff.length > 0 && (
                <CardContent><pre className="overflow-auto rounded-md bg-muted p-3 font-mono text-xs leading-relaxed">{v.diff.map((l) => <div key={l} className={cn(l.startsWith('+') && 'text-ok', l.startsWith('-') && 'text-destructive')}>{l}</div>)}</pre></CardContent>
              )}
            </Card>
          );
        })}
      </TabsContent>

      <TabsContent value="stability" className="mt-4 grid gap-6">
        {(() => {
          const st = stability(a.id, allRuns);
          return (
            <>
              <div className="grid grid-cols-2 gap-4 xl:grid-cols-4">
                {[['Mean score', `${st.mean}`, 'all scored runs'], ['Spread between runs', `± ${st.spread}`, 'standard deviation'], ['Spread, last 6 runs', `± ${st.recentSpread}`, st.recentSpread > st.spread ? 'less stable lately' : 'steadier lately'], ['Range', `${st.range[0]}–${st.range[1]}`, 'lowest to highest']].map(([k, v, h]) => (
                  <Card key={k} className="gap-1 py-4"><CardContent className="grid gap-1"><span className="text-xs text-muted-foreground">{k}</span><span className="font-heading text-2xl font-light tabular-nums">{v}</span><span className="text-xs text-muted-foreground">{h}</span></CardContent></Card>
                ))}
              </div>
              <div className="grid gap-6 xl:grid-cols-2">
                <Card><CardHeader><CardTitle>Which criteria wobble</CardTitle><CardDescription>Spread of each criterion between runs. High spread means the score depends on luck, not the agent.</CardDescription></CardHeader><CardContent><BarsChart data={st.perCriterion} x="criterion" layout="vertical" className="h-[260px]" series={[{ key: 'spread', label: 'Spread (± points)', color: 'var(--chart-3)' }]} /></CardContent></Card>
                <Card>
                  <CardHeader><CardTitle>Repeated runs</CardTitle><CardDescription>Same tester, suite and sheet run several times in a batch.</CardDescription></CardHeader>
                  <CardContent className="grid gap-3">
                    {st.repeats.map((r) => {
                      const m = r.scores.reduce((x, y) => x + y, 0) / r.scores.length;
                      return (
                        <Link key={r.batch} href={`/batches/${r.batch}`} className="grid gap-2 rounded-md border p-3 hover:bg-muted/50">
                          <div className="flex justify-between text-sm"><span>Batch {r.batch} · {r.runs} repeats</span><span className="tabular-nums">mean {Math.round(m)} · range {Math.min(...r.scores)}–{Math.max(...r.scores)}</span></div>
                          <div className="relative h-6 rounded bg-muted">{r.scores.map((v, i) => <span key={i} className="absolute top-1 size-4 -translate-x-1/2 rounded-full bg-primary" style={{ left: `${v}%` }} title={`${v}`} />)}<span className="absolute inset-y-0 w-px bg-foreground" style={{ left: `${m}%` }} /></div>
                          <div className="flex justify-between font-mono text-[10px] text-muted-foreground"><span>0</span><span>50</span><span>100</span></div>
                        </Link>
                      );
                    })}
                    <p className="text-xs text-muted-foreground">Tip: repeat each pair 3 times in a batch before trusting a change of less than ±{st.spread} points.</p>
                  </CardContent>
                </Card>
              </div>
            </>
          );
        })()}
      </TabsContent>

      <TabsContent value="runs" className="mt-4">
        <Card className="py-0">
          <Table>
            <TableHeader><TableRow><TableHead>Run</TableHead><TableHead>Status</TableHead><TableHead>Version</TableHead><TableHead>Started</TableHead><TableHead className="text-right">p50</TableHead><TableHead className="text-right">Talk-overs</TableHead><TableHead className="text-right">Score</TableHead></TableRow></TableHeader>
            <TableBody>{runs.slice(0, 20).map((r) => <TableRow key={r.id}><TableCell className="font-mono"><Link href={`/runs/${r.id}`} className="hover:underline">{r.id.slice(0, 8)}</Link></TableCell><TableCell><StatusBadge status={r.status} coverage={r.coverage} /></TableCell><TableCell className="font-mono text-xs">{r.version}</TableCell><TableCell className="text-muted-foreground">{r.started}</TableCell><TableCell className="text-right font-mono text-xs">{r.p50 ? `${r.p50} ms` : '—'}</TableCell><TableCell className="text-right tabular-nums">{r.talkOvers}</TableCell><TableCell className="text-right text-lg"><ScoreNumber value={r.score} /></TableCell></TableRow>)}</TableBody>
          </Table>
        </Card>
      </TabsContent>

      <TabsContent value="config" className="mt-4 grid gap-4">
        <div className="flex justify-end"><Button variant="outline" size="sm" onClick={refetch}><RefreshCw /> Refetch from {platform(a.platform).label}</Button></div>
        <AgentConfig config={config} platform={a.platform} fetched={a.fetched} />
      </TabsContent>
    </Tabs>
  );
}
