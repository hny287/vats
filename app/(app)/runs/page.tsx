'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Download, Play, Search, Waypoints } from 'lucide-react';
import { PageHeader } from '@/components/vats/page-header';
import { PlatformBadge, ScoreNumber, StatusBadge } from '@/components/vats/bits';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { useData } from '@/components/vats/data-context';

const PAGE = 15;

export default function RunsPage() {
  const { runs: ALL_RUNS, agents: AGENTS, agent, suite } = useData();
  const router = useRouter();
  const [q, setQ] = useState('');
  const [status, setStatus] = useState('all');
  const [target, setTarget] = useState('all');
  const [page, setPage] = useState(0);
  const [picked, setPicked] = useState<string[]>([]);
  const rows = useMemo(() => ALL_RUNS.filter((r) =>
    (status === 'all' || r.status === status) && (target === 'all' || r.target === target) &&
    (!q || `${r.id} ${agent(r.tester).name} ${agent(r.target).name} ${suite(r.suite).name}`.toLowerCase().includes(q.toLowerCase()))), [q, status, target, ALL_RUNS, agent, suite]);
  const pages = Math.max(1, Math.ceil(rows.length / PAGE));
  const view = rows.slice(page * PAGE, page * PAGE + PAGE);
  const toggle = (id: string) => setPicked((p) => (p.includes(id) ? p.filter((x) => x !== id) : [...p.slice(-1), id]));

  return (
    <>
      <PageHeader title="Runs" description={`${ALL_RUNS.length} runs. Pick two to compare them.`} actions={<><Button variant="outline"><Download /> Export CSV</Button><Button asChild><Link href="/run"><Play /> Run test</Link></Button></>} />
      <div className="grid gap-4 p-4 md:p-8">
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative w-full sm:w-72"><Search className="absolute top-2.5 left-2.5 size-4 text-muted-foreground" /><Input className="pl-8" placeholder="Search runs, agents, suites" value={q} onChange={(e) => { setQ(e.target.value); setPage(0); }} /></div>
          <Select value={status} onValueChange={(v) => { setStatus(v); setPage(0); }}>
            <SelectTrigger className="w-40"><SelectValue /></SelectTrigger>
            <SelectContent><SelectItem value="all">All statuses</SelectItem>{['live', 'scoring', 'done', 'stopped', 'error'].map((s) => <SelectItem key={s} value={s} className="capitalize">{s}</SelectItem>)}</SelectContent>
          </Select>
          <Select value={target} onValueChange={(v) => { setTarget(v); setPage(0); }}>
            <SelectTrigger className="w-52"><SelectValue /></SelectTrigger>
            <SelectContent><SelectItem value="all">All targets</SelectItem>{AGENTS.filter((a) => a.role === 'target').map((a) => <SelectItem key={a.id} value={a.id}>{a.name}</SelectItem>)}</SelectContent>
          </Select>
          <span className="ml-auto text-sm text-muted-foreground">{rows.length} runs</span>
          <Button disabled={picked.length !== 2} onClick={() => router.push(`/compare?a=${picked[0]}&b=${picked[1]}`)}><Waypoints /> Compare {picked.length}/2</Button>
        </div>
        <Card className="py-0">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="w-10" /><TableHead>Run</TableHead><TableHead>Status</TableHead><TableHead>Tester → target</TableHead><TableHead>Suite</TableHead><TableHead>Version</TableHead>
                <TableHead>Started</TableHead><TableHead className="text-right">Length</TableHead><TableHead className="text-right">p50</TableHead><TableHead className="text-right">Cost</TableHead><TableHead className="text-right">Score</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {view.length === 0 && <TableRow><TableCell colSpan={11} className="py-12 text-center text-muted-foreground">No runs match these filters.</TableCell></TableRow>}
              {view.map((r) => {
                const t = agent(r.tester); const g = agent(r.target);
                return (
                  <TableRow key={r.id} data-state={picked.includes(r.id) ? 'selected' : undefined}>
                    <TableCell><Checkbox aria-label={`Select run ${r.id}`} checked={picked.includes(r.id)} onCheckedChange={() => toggle(r.id)} disabled={r.score === undefined} /></TableCell>
                    <TableCell className="font-mono"><Link href={`/runs/${r.id}`} className="hover:underline">{r.id.slice(0, 8)}</Link></TableCell>
                    <TableCell><StatusBadge status={r.status} /></TableCell>
                    <TableCell>
                      <Link href={`/runs/${r.id}`} className="flex flex-wrap items-center gap-1.5 hover:underline"><span className="text-tester">{t.name}</span><span className="text-muted-foreground">→</span><span className="text-target">{g.name}</span></Link>
                      <div className="mt-1 flex gap-1"><PlatformBadge id={t.platform} /><PlatformBadge id={g.platform} /></div>
                    </TableCell>
                    <TableCell className="text-sm">{suite(r.suite).name}</TableCell>
                    <TableCell className="font-mono text-xs">{r.version}</TableCell>
                    <TableCell className="whitespace-nowrap text-muted-foreground">{r.started}</TableCell>
                    <TableCell className="text-right font-mono tabular-nums">{r.duration}</TableCell>
                    <TableCell className="text-right font-mono text-xs tabular-nums">{r.p50 ? `${r.p50} ms` : '—'}</TableCell>
                    <TableCell className="text-right tabular-nums">${r.cost.toFixed(2)}</TableCell>
                    <TableCell className="text-right text-lg"><ScoreNumber value={r.score} /></TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </Card>
        <div className="flex items-center justify-end gap-2 text-sm">
          <span className="text-muted-foreground">Page {page + 1} of {pages}</span>
          <Button variant="outline" size="sm" disabled={page === 0} onClick={() => setPage((p) => p - 1)}>Previous</Button>
          <Button variant="outline" size="sm" disabled={page >= pages - 1} onClick={() => setPage((p) => p + 1)}>Next</Button>
        </div>
      </div>
    </>
  );
}
