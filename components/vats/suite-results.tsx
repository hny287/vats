'use client';

import { LineChart, Line } from 'recharts';
import { BarsChart } from '@/components/vats/charts';
import { Bar, ScoreNumber } from '@/components/vats/bits';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { cn } from '@/lib/utils';
import { targetName } from '@/lib/data';
import { CATEGORIES, suiteStats } from '@/lib/insights';
import { useData } from '@/components/vats/data-context';

function Spark({ data }: { data: { score: number | null }[] }) {
  return <LineChart width={96} height={28} data={data}><Line dataKey="score" stroke="var(--chart-1)" strokeWidth={1.5} dot={false} connectNulls isAnimationActive={false} /></LineChart>;
}
const DIFF: Record<string, string> = { Easy: 'text-ok', Medium: 'text-warn', Hard: 'text-destructive' };

export function SuiteResults({ suite }: { suite: import('@/lib/mock').Suite }) {
  const { runs } = useData();
  const s = suiteStats(suite, runs);
  const byCat = CATEGORIES.map((c) => { const cs = s.cases.filter((x) => x.category === c); return cs.length ? { category: c, score: Math.round(cs.reduce((a, x) => a + x.avg, 0) / cs.length), breaks: Math.round(cs.reduce((a, x) => a + x.breakRate, 0) / cs.length) } : null; }).filter(Boolean) as { category: string; score: number; breaks: number }[];
  return (
    <div className="grid gap-6">
      <div className="grid grid-cols-2 gap-4 xl:grid-cols-5">
        {[['Runs, 28 days', `${s.runs}`], ['Targets tested', `${s.targets.length}`], ['Average case score', `${s.avg}`], ['Cases passed', `${s.pass}%`], ['Hardest case', s.cases.slice().sort((a, b) => a.avg - b.avg)[0]?.title ?? '—']].map(([k, v]) => (
          <Card key={k} className="gap-1 py-4"><CardContent className="grid gap-1"><span className="text-xs text-muted-foreground">{k}</span><span className="truncate font-heading text-2xl font-light tabular-nums">{v}</span></CardContent></Card>
        ))}
      </div>
      <Card className="py-0">
        <Table>
          <TableHeader><TableRow><TableHead>Case</TableHead><TableHead>Category</TableHead><TableHead>Difficulty</TableHead><TableHead className="text-right">Runs</TableHead><TableHead className="w-40">Pass rate</TableHead><TableHead className="text-right">Breaks target</TableHead><TableHead className="text-right">Spread</TableHead><TableHead className="text-right">p50</TableHead><TableHead>Weakest target</TableHead><TableHead>28 days</TableHead><TableHead className="text-right">Avg</TableHead></TableRow></TableHeader>
          <TableBody>
            {s.cases.map((c) => (
              <TableRow key={c.id}>
                <TableCell><span className="font-mono text-xs text-muted-foreground">{c.id}</span> {c.title}<div className="mt-1 flex flex-wrap gap-1">{c.tags.map((t) => <Badge key={t} variant="outline" className="text-[10px]">{t}</Badge>)}</div></TableCell>
                <TableCell className="text-sm">{c.category}</TableCell>
                <TableCell className={cn('text-sm font-medium', c.difficulty && DIFF[c.difficulty])}>{c.difficulty ?? '—'}</TableCell>
                <TableCell className="text-right tabular-nums">{c.runs}</TableCell>
                <TableCell><div className="flex items-center gap-2"><Bar value={c.pass} /><span className="w-9 text-right text-xs tabular-nums">{c.pass}%</span></div></TableCell>
                <TableCell className={cn('text-right tabular-nums', c.breakRate > 25 && 'text-destructive')}>{c.breakRate}%</TableCell>
                <TableCell className="text-right tabular-nums">± {c.spread}</TableCell>
                <TableCell className="text-right font-mono text-xs tabular-nums">{c.p50 === null ? '—' : `${c.p50} ms`}</TableCell>
                <TableCell className="text-sm">{c.worstTarget ? targetName(c.worstTarget) : '—'}</TableCell>
                <TableCell><Spark data={c.series} /></TableCell>
                <TableCell className="text-right text-lg"><ScoreNumber value={c.runs ? c.avg : undefined} /></TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </Card>
      <div className="grid gap-6">
        <Card><CardHeader><CardTitle>By category</CardTitle><CardDescription>Average score and how often a case breaks the target (scores under 50).</CardDescription></CardHeader><CardContent><BarsChart data={byCat} x="category" series={[{ key: 'score', label: 'Avg score', color: 'var(--chart-1)' }, { key: 'breaks', label: 'Break rate %', color: 'var(--destructive)' }]} /></CardContent></Card>

      </div>
    </div>
  );
}
