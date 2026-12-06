'use client';

import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { ArrowLeftRight } from 'lucide-react';
import { PageHeader } from '@/components/vats/page-header';
import { ScoreNumber } from '@/components/vats/bits';
import { CriteriaRadar } from '@/components/vats/charts';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { cn } from '@/lib/utils';
import { critNames, critVal } from '@/lib/data';
import { useData } from '@/components/vats/data-context';

function Delta({ a, b, lowerBetter, unit = '' }: { a: number; b: number; lowerBetter?: boolean; unit?: string }) {
  const d = b - a;
  if (!d) return <span className="text-muted-foreground">same</span>;
  const good = lowerBetter ? d < 0 : d > 0;
  return <span className={cn('font-medium tabular-nums', good ? 'text-ok' : 'text-destructive')}>{d > 0 ? '+' : ''}{Math.round(d * 100) / 100}{unit}</span>;
}

export function Compare() {
  const sp = useSearchParams();
  const router = useRouter();
  const { runs: ALL_RUNS, agent } = useData();
  const findRun = (id: string) => ALL_RUNS.find((r) => r.id === id);
  const targetName = (id: string) => agent(id).name;
  const done = ALL_RUNS.filter((r) => r.score !== undefined);
  const b = findRun(sp.get('b') ?? '') ?? done[0];
  const a = findRun(sp.get('a') ?? '') ?? done.find((r) => r.id !== b?.id && r.target === b?.target) ?? done.find((r) => r.id !== b?.id);
  if (!a || !b) {
    return (
      <>
        <PageHeader title="Compare runs" description="Side by side: what changed between two runs, by criterion, case and measurement." />
        <div className="p-4 md:p-8"><Card className="max-w-xl py-10"><CardContent className="grid gap-2 text-center"><p className="font-medium">You need two finished runs to compare.</p><p className="text-sm text-muted-foreground">{done.length === 1 ? 'One run has finished so far.' : 'No runs have finished yet.'} Run a test, then come back here or pick two runs on the Runs page.</p><Link href="/run" className="text-sm text-primary underline">Run a test</Link></CardContent></Card></div>
      </>
    );
  }
  const sameSuite = a.suite === b.suite;
  const set = (k: 'a' | 'b', v: string) => router.replace(`/compare?a=${k === 'a' ? v : a.id}&b=${k === 'b' ? v : b.id}`);
  const names = critNames([a, b]);
  const side = (r: typeof a) => ((r as unknown as { sides?: Record<string, Record<string, number | null>> }).sides?.target ?? {});
  const ga = side(a), gb = side(b);
  const label = (r: typeof a) => `${r.id} · ${targetName(r.target)} ${r.version} · ${r.started}`;
  const rows: [string, number, number, boolean, string][] = [
    ['Overall score', a.score ?? 0, b.score ?? 0, false, ''], ['Expected outcomes met', a.passRate, b.passRate, false, '%'], ['Latency p50', a.p50, b.p50, true, ' ms'], ['Latency p90', a.p90, b.p90, true, ' ms'],
    ['Talk-overs', a.talkOvers, b.talkOvers, true, ''], ['Silences > 3 s', a.silences, b.silences, true, ''], ['Talk ratio (target)', a.talkRatio ?? 0, b.talkRatio ?? 0, false, '%'], ['Cost', a.cost, b.cost, true, ' $'],
  ];

  return (
    <>
      <PageHeader title="Compare runs" description="Side by side: what changed between two runs, by criterion, case and measurement." />
      <div className="grid gap-6 p-4 md:p-8">
        <Card>
          <CardContent className="grid items-end gap-4 md:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)]">
            <div className="grid gap-2"><Label>Baseline (A)</Label><Select value={a.id} onValueChange={(v) => set('a', v)}><SelectTrigger className="w-full"><SelectValue /></SelectTrigger><SelectContent>{done.map((r) => <SelectItem key={r.id} value={r.id}>{label(r)}</SelectItem>)}</SelectContent></Select></div>
            <Button variant="ghost" size="icon" aria-label="Swap" onClick={() => router.replace(`/compare?a=${b.id}&b=${a.id}`)}><ArrowLeftRight /></Button>
            <div className="grid gap-2"><Label>Candidate (B)</Label><Select value={b.id} onValueChange={(v) => set('b', v)}><SelectTrigger className="w-full"><SelectValue /></SelectTrigger><SelectContent>{done.map((r) => <SelectItem key={r.id} value={r.id}>{label(r)}</SelectItem>)}</SelectContent></Select></div>
          </CardContent>
        </Card>
        <div className="grid gap-6 lg:grid-cols-3">
          {[a, b].map((r, i) => (
            <Card key={r.id}>
              <CardHeader><CardDescription>{i ? 'Candidate (B)' : 'Baseline (A)'}</CardDescription><CardTitle><Link href={`/runs/${r.id}`} className="font-mono hover:underline">{r.id.slice(0, 8)}</Link></CardTitle></CardHeader>
              <CardContent className="grid gap-2 text-sm">
                <ScoreNumber value={r.score} className="text-6xl" />
                <span><span className="text-tester">{agent(r.tester).name}</span> → <span className="text-target">{targetName(r.target)}</span> <span className="font-mono">{r.version}</span></span>
                <span className="text-muted-foreground">{r.started} · {r.duration}</span>
              </CardContent>
            </Card>
          ))}
          <Card>
            <CardHeader><CardTitle>Shape</CardTitle></CardHeader>
            <CardContent><CriteriaRadar data={names.map((c) => ({ criterion: c.split(' ')[0], A: critVal(a, c) ?? 0, B: critVal(b, c) ?? 0 }))} series={[{ key: 'A', label: `A ${a.id}`, color: 'var(--chart-3)' }, { key: 'B', label: `B ${b.id}`, color: 'var(--chart-1)' }]} /></CardContent>
          </Card>
        </div>
        <div className="grid gap-6 xl:grid-cols-2">
          <Card className="py-0">
            <Table>
              <TableHeader><TableRow><TableHead>Criterion</TableHead><TableHead className="text-right">A</TableHead><TableHead className="text-right">B</TableHead><TableHead className="text-right">Change</TableHead></TableRow></TableHeader>
              <TableBody>{names.map((c) => { const x = critVal(a, c), y = critVal(b, c); return <TableRow key={c}><TableCell>{c}</TableCell><TableCell className="text-right tabular-nums">{x ?? '—'}</TableCell><TableCell className="text-right tabular-nums">{y ?? '—'}</TableCell><TableCell className="text-right">{x !== null && y !== null ? <Delta a={x} b={y} /> : <span className="text-muted-foreground">—</span>}</TableCell></TableRow>; })}</TableBody>
            </Table>
          </Card>
          <Card className="py-0">
            <Table>
              <TableHeader><TableRow><TableHead>Measurement</TableHead><TableHead className="text-right">A</TableHead><TableHead className="text-right">B</TableHead><TableHead className="text-right">Change</TableHead></TableRow></TableHeader>
              <TableBody>{rows.map(([k, x, y, lower, u]) => <TableRow key={k}><TableCell>{k}</TableCell><TableCell className="text-right font-mono tabular-nums">{x}{u.trim() === '$' ? '' : u}</TableCell><TableCell className="text-right font-mono tabular-nums">{y}{u.trim() === '$' ? '' : u}</TableCell><TableCell className="text-right"><Delta a={x} b={y} lowerBetter={lower} unit={u.trim() === '$' ? '' : u} /></TableCell></TableRow>)}</TableBody>
            </Table>
          </Card>
        </div>
        <Card>
          <CardHeader><CardTitle>Cases</CardTitle><CardDescription>{sameSuite ? 'Same suite on both runs, so each case can be compared directly.' : 'These runs used different suites, so cases are not compared.'}</CardDescription></CardHeader>
          <CardContent className="px-0">
            <Table>
              <TableHeader><TableRow><TableHead className="pl-6">Case</TableHead><TableHead className="text-right">A</TableHead><TableHead className="text-right">B</TableHead><TableHead className="pr-6 text-right">Change</TableHead></TableRow></TableHeader>
              <TableBody>
                {sameSuite && [...new Set([...Object.keys(a.perCase ?? {}), ...Object.keys(b.perCase ?? {})])].sort().map((k) => {
                  const x = a.perCase?.[k] ?? null, y = b.perCase?.[k] ?? null;
                  return <TableRow key={k}><TableCell className="pl-6 font-mono text-xs">{k}</TableCell><TableCell className="text-right tabular-nums">{x ?? '—'}</TableCell><TableCell className="text-right tabular-nums">{y ?? '—'}</TableCell><TableCell className="pr-6 text-right">{x !== null && y !== null ? <Delta a={x} b={y} /> : <span className="text-muted-foreground">—</span>}</TableCell></TableRow>;
                })}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      </div>
    </>
  );
}
