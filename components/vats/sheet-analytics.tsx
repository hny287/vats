'use client';

import Link from 'next/link';
import { Bar, ScoreNumber } from '@/components/vats/bits';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { cn } from '@/lib/utils';
import { sheetStats } from '@/lib/insights';
import { useData } from '@/components/vats/data-context';

export function SheetAnalytics({ sheet }: { sheet: import('@/lib/mock').Sheet }) {
  const { runs, agent } = useData();
  const s = sheetStats(sheet, runs);
  if (!s.runs.length) return <Card className="py-12"><CardContent className="text-center text-muted-foreground">No finished runs have used this sheet yet. Results appear here after the first one.</CardContent></Card>;
  const scoredCrit = s.crit.filter((c) => c.avg !== null);
  const worst = [...scoredCrit].sort((a, b) => (b.fail ?? 0) - (a.fail ?? 0))[0];
  return (
    <div className="grid gap-6">
      <div className="grid grid-cols-2 gap-4 xl:grid-cols-4">
        {[['Runs scored', `${s.runs.length}`], ['Average score', `${Math.round(s.runs.reduce((a, r) => a + (r.score ?? 0), 0) / s.runs.length)}`], ['Criteria scored', `${scoredCrit.length} of ${s.crit.length}`], ['Fails most', worst?.name ?? '—']].map(([k, v]) => (
          <Card key={k} className="gap-1 py-4"><CardContent className="grid gap-1"><span className="text-xs text-muted-foreground">{k}</span><span className="truncate font-heading text-2xl font-light tabular-nums">{v}</span></CardContent></Card>
        ))}
      </div>
      <Card className="py-0">
        <Table>
          <TableHeader><TableRow><TableHead>Criterion</TableHead><TableHead>Kind</TableHead><TableHead className="text-right">Weight</TableHead><TableHead className="w-40">Average</TableHead><TableHead className="text-right">Fail rate</TableHead><TableHead className="text-right">Spread between runs</TableHead><TableHead className="text-right">Scored in</TableHead></TableRow></TableHeader>
          <TableBody>
            {s.crit.map((c) => (
              <TableRow key={c.name}>
                <TableCell className="font-medium">{c.name}</TableCell>
                <TableCell><Badge variant="outline">{c.judged ? 'judged' : 'measured'}</Badge></TableCell>
                <TableCell className="text-right tabular-nums">{c.weight}%</TableCell>
                <TableCell>{c.avg === null ? <span className="text-xs text-muted-foreground">not scored yet</span> : <div className="flex items-center gap-2"><Bar value={c.avg} /><span className="w-8 text-right tabular-nums">{c.avg}</span></div>}</TableCell>
                <TableCell className={cn('text-right tabular-nums', (c.fail ?? 0) > 25 && 'text-destructive')}>{c.fail === null ? '—' : `${c.fail}%`}</TableCell>
                <TableCell className="text-right tabular-nums">{c.spread === null ? '—' : `± ${c.spread}`}</TableCell>
                <TableCell className="text-right tabular-nums">{c.scoredIn} of {s.runs.length} runs</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </Card>
      <Card><CardHeader><CardTitle>Recent runs with this sheet</CardTitle><CardDescription>Judge evidence and confidence for each case are in the run report.</CardDescription></CardHeader><CardContent className="grid gap-1">
        {s.runs.slice(0, 8).map((r) => <Link key={r.id} href={`/runs/${r.id}`} className="grid grid-cols-[72px_minmax(0,1fr)_auto] items-center gap-3 rounded-md px-2 py-1.5 text-sm hover:bg-muted"><span className="font-mono text-xs text-muted-foreground">{r.id.slice(0, 8)}</span><span className="truncate">{agent(r.target).name} · {r.started}</span><ScoreNumber value={r.score} /></Link>)}
      </CardContent></Card>
    </div>
  );
}
