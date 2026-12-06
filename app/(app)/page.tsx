'use client';

import { useState } from 'react';
import Link from 'next/link';
import { ArrowDownRight, ArrowRight, ArrowUpRight, Play, Radio, Siren } from 'lucide-react';
import { PageHeader } from '@/components/vats/page-header';
import { ConnStatus, PlatformBadge, ScoreNumber, StatusBadge } from '@/components/vats/bits';
import { AreaTrend, BarsChart, TrendChart } from '@/components/vats/charts';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardAction, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Progress } from '@/components/ui/progress';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';
import { cn } from '@/lib/utils';
import { critNames, critVal, daily, dayLabel, kpis } from '@/lib/data';
import { useEffect } from 'react';
import { useData } from '@/components/vats/data-context';

const COLORS = ['var(--chart-1)', 'var(--chart-2)', 'var(--chart-3)'];

function Kpi({ label, value, unit, delta, good, hint }: { label: string; value: string | number; unit?: string; delta?: number; good?: 'up' | 'down'; hint?: string }) {
  const better = delta === undefined || delta === 0 ? null : good === 'down' ? delta < 0 : delta > 0;
  return (
    <Card className="gap-2 py-4">
      <CardContent className="grid gap-1">
        <span className="text-xs text-muted-foreground">{label}</span>
        <span className="font-heading text-3xl font-light tabular-nums">{value}<span className="ml-0.5 text-base font-normal text-muted-foreground">{unit}</span></span>
        <span className="flex items-center gap-1 text-xs">
          {delta !== undefined && delta !== 0 && (
            <span className={cn('inline-flex items-center font-medium', better ? 'text-ok' : 'text-destructive')}>
              {delta > 0 ? <ArrowUpRight className="size-3.5" /> : <ArrowDownRight className="size-3.5" />}{Math.abs(delta)}{unit === '%' || unit === ' ms' ? unit : ''}
            </span>
          )}
          <span className="text-muted-foreground">{hint ?? 'vs previous 7 days'}</span>
        </span>
      </CardContent>
    </Card>
  );
}

export default function OverviewPage() {
  const { agents: AGENTS, connections: CONNECTIONS, runs: ALL_RUNS, alerts: ALERTS, agent, versions: VERSIONS, models } = useData();
  const [lk, setLk] = useState<{ up: boolean; ms?: number; rooms: unknown[] } | null>(null);
  useEffect(() => { fetch('/api/rooms', { cache: 'no-store' }).then((r) => r.json()).then(setLk).catch(() => setLk({ up: false, rooms: [] })); }, []);
  const targetName = (id: string) => agent(id).name;
  const [range, setRange] = useState('28');
  const n = Number(range);
  const TARGETS = [...new Set(ALL_RUNS.filter((r) => r.score !== undefined).map((r) => r.target))].slice(0, 3);
  const { now, prev } = kpis(undefined, ALL_RUNS);
  const perTarget = TARGETS.map((t) => daily(t, ALL_RUNS));
  const merged = daily(undefined, ALL_RUNS).map((d, i) => ({ day: d.day, ...Object.fromEntries(TARGETS.flatMap((t, j) => [[`s${j}`, perTarget[j][i].score], [`l${j}`, perTarget[j][i].p50]])) })).slice(-n - 1);
  const all = daily(undefined, ALL_RUNS).slice(-n - 1).map((d) => ({ ...d, done: d.runs - d.errors }));
  const refs = VERSIONS.filter((v) => v.diff.length && merged.some((m) => m.day === dayLabel(v.ts))).map((v) => ({ x: dayLabel(v.ts), label: `${targetName(v.target).split(' ')[0]} ${v.v}` }));
  const recent = ALL_RUNS.filter((r) => ALL_RUNS.length > 0 && r.ts > ALL_RUNS[0].ts - 7 * 86_400_000 && r.score !== undefined);
  const weakest = critNames(recent).map((c) => { const vs = recent.map((r) => critVal(r, c)).filter((v): v is number => v !== null); return { criterion: c, score: Math.round(vs.reduce((x, y) => x + y, 0) / (vs.length || 1)) }; }).sort((a, b) => a.score - b.score).slice(0, 8);
  const live = ALL_RUNS.filter((r) => ['queued', 'live', 'scoring', 'connecting', 'collecting'].includes(r.status));
  const open = ALERTS.filter((a) => a.state === 'open');

  return (
    <>
      <PageHeader title="Overview" description="How your voice agents are doing across every run, platform and criterion." actions={
        <>
          <ToggleGroup type="single" variant="outline" value={range} onValueChange={(v) => v && setRange(v)} aria-label="Range"><ToggleGroupItem value="7">7 days</ToggleGroupItem><ToggleGroupItem value="14">14 days</ToggleGroupItem><ToggleGroupItem value="28">28 days</ToggleGroupItem></ToggleGroup>
          <Button asChild><Link href="/run"><Play /> Run test</Link></Button>
        </>
      } />
      <div className="grid gap-6 p-4 md:p-8">
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-6">
          <Kpi label="Runs, last 7 days" value={now.runs} delta={now.runs - prev.runs} />
          <Kpi label="Average score" value={now.score} delta={now.score - prev.score} good="up" />
          <Kpi label="Expected outcomes met" value={now.pass} unit="%" delta={now.pass - prev.pass} good="up" />
          <Kpi label="Response latency p50" value={now.p50} unit=" ms" delta={now.p50 - prev.p50} good="down" />
          <Kpi label="Talk-overs per run" value={now.talkOvers} delta={Math.round((now.talkOvers - prev.talkOvers) * 10) / 10} good="down" />
          <Kpi label="Spend, last 7 days" value={`$${now.cost.toFixed(2)}`} hint={`${now.errors} failed runs`} />
        </div>

        {live.length > 0 && (
          <Card className="gap-3 py-4">
            <CardHeader><CardTitle className="flex items-center gap-2 text-base"><Radio className="size-4 text-destructive" /> Happening now</CardTitle></CardHeader>
            <CardContent className="grid gap-3 md:grid-cols-2">
              {live.map((r) => (
                <Link key={r.id} href={`/runs/${r.id}`} className="grid gap-2 rounded-md border p-3 hover:bg-muted/50">
                  <div className="flex items-center justify-between gap-2"><span className="truncate text-sm"><span className="text-tester">{agent(r.tester).name}</span> → <span className="text-target">{agent(r.target).name}</span></span><StatusBadge status={r.status} /></div>
                  <Progress value={r.status === 'live' ? 66 : r.status === 'queued' ? 3 : 92} />
                  <span className="text-xs text-muted-foreground">{r.status === 'live' ? `case ${r.caseNow ?? 1} · ${r.duration} elapsed` : r.status === 'queued' ? 'waiting for the run worker' : 'scoring'}</span>
                </Link>
              ))}
            </CardContent>
          </Card>
        )}

        <div className="grid gap-6 xl:grid-cols-2">
          <Card>
            <CardHeader><CardTitle>Score by target</CardTitle><CardDescription>Daily average. Dashed lines mark config changes on the platform.</CardDescription></CardHeader>
            <CardContent><TrendChart data={merged} x="day" domain={[40, 100]} refs={refs} series={TARGETS.map((t, i) => ({ key: `s${i}`, label: targetName(t), color: COLORS[i] }))} /></CardContent>
          </Card>
          <Card>
            <CardHeader><CardTitle>Response latency p50 by target</CardTitle><CardDescription>Measured in our room: from the end of tester speech to the start of target speech.</CardDescription></CardHeader>
            <CardContent><TrendChart data={merged} x="day" unit="" series={TARGETS.map((t, i) => ({ key: `l${i}`, label: targetName(t), color: COLORS[i] }))} /></CardContent>
          </Card>
          <Card>
            <CardHeader><CardTitle>Runs per day</CardTitle><CardDescription>Finished and failed.</CardDescription></CardHeader>
            <CardContent><BarsChart data={all} x="day" stacked series={[{ key: 'done', label: 'Finished', color: 'var(--chart-1)' }, { key: 'errors', label: 'Failed', color: 'var(--destructive)' }]} /></CardContent>
          </Card>
          <Card>
            <CardHeader><CardTitle>Spend per day</CardTitle><CardDescription>Platform minutes plus judge and STT usage, in US dollars.</CardDescription></CardHeader>
            <CardContent><AreaTrend data={all} x="day" y="cost" label="Spend ($)" color="var(--chart-5)" /></CardContent>
          </Card>
        </div>

        <div className="grid gap-6 xl:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
          <Card>
            <CardHeader><CardTitle>Targets</CardTitle><CardDescription>Last 7 days.</CardDescription><CardAction><Button variant="ghost" size="sm" asChild><Link href="/agents">All agents <ArrowRight /></Link></Button></CardAction></CardHeader>
            <CardContent className="px-0">
              <Table>
                <TableHeader><TableRow><TableHead className="pl-6">Target</TableHead><TableHead className="text-right">Runs</TableHead><TableHead className="text-right">Avg</TableHead><TableHead className="text-right">p50</TableHead><TableHead className="text-right">Talk-overs</TableHead><TableHead className="pr-6">Alerts</TableHead></TableRow></TableHeader>
                <TableBody>
                  {AGENTS.filter((a) => a.role === 'target').map((a) => {
                    const k = kpis(a.id, ALL_RUNS).now; const al = open.filter((x) => x.target === a.id).length;
                    const rs = recent.filter((r) => r.target === a.id);
                    return (
                      <TableRow key={a.id} className="relative">
                        <TableCell className="pl-6"><Link href={`/agents/${a.id}`} className="font-medium after:absolute after:inset-0 hover:underline">{a.name}</Link><div className="mt-1"><PlatformBadge id={a.platform} /></div></TableCell>
                        <TableCell className="text-right tabular-nums">{k.runs}</TableCell>
                        <TableCell className="text-right text-lg"><ScoreNumber value={k.done ? k.score : undefined} /></TableCell>
                        <TableCell className="text-right font-mono text-xs tabular-nums">{k.done ? `${k.p50} ms` : '—'}</TableCell>
                        <TableCell className="text-right tabular-nums">{rs.length ? (rs.reduce((x, r) => x + r.talkOvers, 0) / rs.length).toFixed(1) : '—'}</TableCell>
                        <TableCell className="pr-6">{al ? <Badge variant="destructive">{al} open</Badge> : <span className="text-xs text-muted-foreground">none</span>}</TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
          <Card>
            <CardHeader><CardTitle>Weakest criteria</CardTitle><CardDescription>Average score across all targets, last 7 days.</CardDescription></CardHeader>
            <CardContent><BarsChart data={weakest} x="criterion" layout="vertical" className="h-[260px]" series={[{ key: 'score', label: 'Score', color: 'var(--chart-2)' }]} /></CardContent>
          </Card>
        </div>

        <div className="grid gap-6 lg:grid-cols-3">
          <Card>
            <CardHeader><CardTitle className="flex items-center gap-2"><Siren className="size-4" /> Open regressions</CardTitle><CardAction><Button variant="ghost" size="sm" asChild><Link href="/alerts">View all</Link></Button></CardAction></CardHeader>
            <CardContent className="grid gap-3">
              {open.map((a) => (
                <Link key={a.id} href="/alerts" className="grid gap-1 rounded-md border p-3 hover:bg-muted/50">
                  <div className="flex items-center justify-between gap-2"><span className="text-sm font-medium">{a.title}</span><Badge variant={a.severity === 'high' ? 'destructive' : 'secondary'}>{a.severity}</Badge></div>
                  <span className="text-xs text-muted-foreground">{targetName(a.target)} · {a.metric} {a.before} → {a.after}</span>
                </Link>
              ))}
            </CardContent>
          </Card>
          <Card>
            <CardHeader><CardTitle>Recent runs</CardTitle><CardAction><Button variant="ghost" size="sm" asChild><Link href="/runs">All runs</Link></Button></CardAction></CardHeader>
            <CardContent className="grid gap-1">
              {ALL_RUNS.filter((r) => !['queued', 'live', 'scoring'].includes(r.status)).slice(0, 7).map((r) => (
                <Link key={r.id} href={`/runs/${r.id}`} className="grid grid-cols-[72px_minmax(0,1fr)_auto] items-center gap-3 rounded-md px-2 py-1.5 text-sm hover:bg-muted">
                  <span className="font-mono text-xs text-muted-foreground">{r.id.slice(0, 8)}</span>
                  <span className="truncate">{targetName(r.target)} <span className="text-xs text-muted-foreground">· {r.started}</span></span>
                  {r.score !== undefined ? <ScoreNumber value={r.score} /> : <StatusBadge status={r.status} />}
                </Link>
              ))}
            </CardContent>
          </Card>
          <Card>
            <CardHeader><CardTitle>System health</CardTitle><CardAction><Button variant="ghost" size="sm" asChild><Link href="/rooms">Rooms</Link></Button></CardAction></CardHeader>
            <CardContent className="grid gap-3 text-sm">
              <div className="flex items-center justify-between rounded-md border p-3"><span><span className="font-medium">LiveKit server</span><span className="block text-xs text-muted-foreground">vats-livekit container · {lk ? `${lk.rooms.length} room${lk.rooms.length === 1 ? '' : 's'} open` : 'checking…'}</span></span><ConnStatus status={lk ? (lk.up ? 'ok' : 'error') : 'untested'} label={lk ? (lk.up ? `up · ${lk.ms} ms` : 'unreachable') : 'checking'} /></div>
              {CONNECTIONS.map((c) => (
                <div key={c.id} className="flex items-center justify-between gap-2 px-1"><span className="truncate">{c.name}</span><ConnStatus status={c.status} /></div>
              ))}
              {models.filter((m) => m.enabled).map((m) => <div key={m.id} className="flex items-center justify-between gap-2 px-1"><span className="truncate">{m.kind === 'llm' ? 'Judge' : 'STT'} · {m.name}</span><ConnStatus status={m.status} /></div>)}
              {models.filter((m) => m.enabled && m.kind === 'llm').length === 0 && <div className="flex items-center justify-between gap-2 px-1"><span>Judge model</span><ConnStatus status="error" label="none configured" /></div>}
            </CardContent>
          </Card>
        </div>
      </div>
    </>
  );
}
