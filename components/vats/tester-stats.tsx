'use client';

import Link from 'next/link';
import { ScoreNumber } from '@/components/vats/bits';
import { BarsChart, TrendChart } from '@/components/vats/charts';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { cn } from '@/lib/utils';
import { useData } from '@/components/vats/data-context';
import { testerStats } from '@/lib/insights';

export function TesterStats({ id }: { id: string }) {
  const { agent, runs, coverage } = useData();
  const s = testerStats(id, runs, coverage);
  const pct = (v: number | null) => (v === null ? '—' : `${v}%`);
  const tiles: [string, string, string, boolean?][] = [
    ['Runs', `${s.runs}`, `${s.errors} failed`], ['Case markers sent', pct(s.markers), 'start_case and end_case received, per case', (s.markers ?? 100) < 92],
    ['Cases with exact boundaries', pct(s.casesCompleted), 'the rest were guessed from the transcript'], ['Average session', s.avgMinutes === null ? '—' : `${s.avgMinutes} min`, 'scored runs'],
    ['Speaking pace', s.wpm === null ? '—' : `${s.wpm} wpm`, 'tester side, from its own track'], ['Target average', s.toughness === null ? '—' : `${s.toughness}`, 'lower means a tougher tester'],
    ['Targets broken', `${s.breaks}`, 'runs scoring under 70'], ['Scored runs', `${s.scored}`, 'finished and scored'],
  ];
  return (
    <div className="grid gap-6">
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        {tiles.map(([k, v, h, warn]) => <Card key={k} className="gap-1 py-4"><CardContent className="grid gap-1"><span className="text-xs text-muted-foreground">{k}</span><span className={cn('font-heading text-2xl font-light tabular-nums', warn && 'text-warn')}>{v}</span><span className="text-xs text-muted-foreground">{h}</span></CardContent></Card>)}
      </div>
      <div className="grid gap-6 xl:grid-cols-2">
        <Card><CardHeader><CardTitle>Runs per day</CardTitle></CardHeader><CardContent><BarsChart data={s.series} x="day" series={[{ key: 'runs', label: 'Runs', color: 'var(--tester)' }]} /></CardContent></Card>
        <Card><CardHeader><CardTitle>Score its targets got</CardTitle><CardDescription>Daily average across every target it tested.</CardDescription></CardHeader><CardContent><TrendChart data={s.series} x="day" domain={[40, 100]} series={[{ key: 'score', label: 'Target score', color: 'var(--chart-1)' }]} /></CardContent></Card>
      </div>
      <div className="grid gap-6 xl:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)]">
        <Card className="py-0">
          <Table>
            <TableHeader><TableRow><TableHead>Target it tested</TableHead><TableHead className="text-right">Runs</TableHead><TableHead className="text-right">Talk-overs per run</TableHead><TableHead className="text-right">Avg score</TableHead></TableRow></TableHeader>
            <TableBody>
              {s.targets.map((t) => <TableRow key={t.target}><TableCell><Link className="hover:underline" href={`/agents/${t.target}`}>{agent(t.target).name}</Link></TableCell><TableCell className="text-right tabular-nums">{t.runs}</TableCell><TableCell className="text-right tabular-nums">{t.talkOvers}</TableCell><TableCell className="text-right text-lg"><ScoreNumber value={t.avg} /></TableCell></TableRow>)}
              {!s.targets.length && <TableRow><TableCell colSpan={4} className="py-8 text-center text-muted-foreground">No scored runs yet.</TableCell></TableRow>}
            </TableBody>
          </Table>
        </Card>
        <Card>
          <CardHeader><CardTitle>Tester problems</CardTitle><CardDescription>Things that make its runs harder to score.</CardDescription></CardHeader>
          <CardContent className="grid gap-2">{s.issues.map((i) => <div key={i.what} className="flex items-center justify-between gap-3 rounded-md border px-3 py-2 text-sm"><span>{i.what}</span><Badge variant={i.count ? 'secondary' : 'outline'}>{i.count}</Badge></div>)}</CardContent>
        </Card>
      </div>
    </div>
  );
}
