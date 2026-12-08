'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Download, Play, Search, Trash2, Waypoints } from 'lucide-react';
import { toast } from 'sonner';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { deleteRuns } from '@/lib/server/actions';
import { PageHeader } from '@/components/vats/page-header';
import { PlatformBadge, StatusBadge } from '@/components/vats/bits';
import { cn } from '@/lib/utils';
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
    (status === 'all' || (status === 'live' ? ['queued', 'preparing', 'connecting', 'live', 'collecting', 'scoring'].includes(r.status) : r.status === status)) && (target === 'all' || r.target === target) &&
    (!q || `${r.id} ${agent(r.tester).name} ${agent(r.target).name} ${suite(r.suite).name}`.toLowerCase().includes(q.toLowerCase()))), [q, status, target, ALL_RUNS, agent, suite]);
  const pages = Math.max(1, Math.ceil(rows.length / PAGE));
  const view = rows.slice(page * PAGE, page * PAGE + PAGE);
  const toggle = (id: string) => setPicked((p) => (p.includes(id) ? p.filter((x) => x !== id) : [...p, id]));
  const comparable = picked.length === 2 && picked.every((id) => ALL_RUNS.find((r) => r.id === id)?.score !== undefined);
  const [confirmDel, setConfirmDel] = useState(false), [deleting, setDeleting] = useState(false);

  const LIVE = ['queued', 'preparing', 'connecting', 'live', 'collecting', 'scoring'];
  const count = (st: string) => ALL_RUNS.filter((r) => (st === 'live' ? LIVE.includes(r.status) : r.status === st)).length;
  const scored = ALL_RUNS.filter((r) => r.score !== undefined);
  const p50s = ALL_RUNS.map((r) => r.p50).filter((x): x is number => !!x).sort((a, b) => a - b);
  const exportCsv = () => {
    const head = ['run', 'status', 'tester', 'target', 'suite', 'version', 'started', 'length', 'p50_ms', 'cost_usd', 'score'];
    const esc = (v: unknown) => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const body = rows.map((r) => [r.id, r.status, agent(r.tester).name, agent(r.target).name, suite(r.suite).name, r.version, r.started, r.duration, r.p50 ?? '', r.cost.toFixed(2), r.score ?? ''].map(esc).join(','));
    const url = URL.createObjectURL(new Blob([[head.join(','), ...body].join('\n')], { type: 'text/csv' }));
    const a = document.createElement('a'); a.href = url; a.download = 'vats-runs.csv'; a.click(); URL.revokeObjectURL(url);
  };
  const chips: [string, string][] = [['all', 'All'], ['live', 'Live'], ['done', 'Done'], ['stopped', 'Stopped'], ['error', 'Error']];

  return (
    <>
      <PageHeader title="Runs" description="Every simulated call, newest first. Pick two finished runs to compare them." actions={<><Button variant="outline" onClick={exportCsv} disabled={!rows.length}><Download /> Export CSV</Button><Button asChild><Link href="/run"><Play className="fill-current" /> Run test</Link></Button></>} />
      <div className="grid gap-6 p-4 md:p-8">
        {/* real figures from the runs below */}
        <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
          {[
            ['Runs', String(ALL_RUNS.length), `${scored.length} scored`],
            ['Live now', String(count('live')), count('live') ? 'in progress' : 'none running'],
            ['Average score', scored.length ? String(Math.round(scored.reduce((a, r) => a + (r.score ?? 0), 0) / scored.length)) : '—', 'of scored runs'],
            ['Median latency p50', p50s.length ? String(p50s[Math.floor(p50s.length / 2)]) : '—', p50s.length ? 'ms, across runs' : 'no measurements yet'],
          ].map(([k, v, hint]) => (
            <Card key={k} className="gap-1 py-4"><div className="grid gap-1 px-6"><span className="text-xs text-muted-foreground">{k}</span><span className="text-3xl font-medium tabular-nums">{v}</span><span className="text-xs text-muted-foreground">{hint}</span></div></Card>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex flex-wrap gap-1 rounded-lg border bg-muted/40 p-1">
            {chips.map(([v, label]) => {
              const n = v === 'all' ? ALL_RUNS.length : count(v);
              return (
                <button key={v} type="button" onClick={() => { setStatus(v); setPage(0); }} aria-pressed={status === v}
                  className={cn('flex h-8 items-center gap-1.5 rounded-md px-3 text-sm transition-colors', status === v ? 'bg-background font-medium shadow-sm ring-1 ring-border' : 'text-muted-foreground hover:text-foreground')}>
                  {v === 'live' && n > 0 && <span className="size-1.5 animate-pulse rounded-full bg-destructive motion-reduce:animate-none" />}{label}<span className="text-xs text-muted-foreground tabular-nums">{n}</span>
                </button>
              );
            })}
          </div>
          <div className="relative w-full sm:w-64"><Search className="absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" /><Input className="pl-9" placeholder="Search runs, agents, suites" value={q} onChange={(e) => { setQ(e.target.value); setPage(0); }} /></div>
          <Select value={target} onValueChange={(v) => { setTarget(v); setPage(0); }}>
            <SelectTrigger className="w-52"><SelectValue /></SelectTrigger>
            <SelectContent><SelectItem value="all">All targets</SelectItem>{AGENTS.filter((a) => a.role === 'target').map((a) => <SelectItem key={a.id} value={a.id}>{a.name}</SelectItem>)}</SelectContent>
          </Select>
          {picked.length > 0 && <Button className="ml-auto" variant="ghost" onClick={() => setPicked([])}>Clear {picked.length}</Button>}
          {picked.length > 0 && (
            <Dialog open={confirmDel} onOpenChange={setConfirmDel}>
              <DialogTrigger asChild><Button variant="outline"><Trash2 /> Delete {picked.length}</Button></DialogTrigger>
              <DialogContent className="sm:max-w-md">
                <DialogHeader><DialogTitle>Delete {picked.length} run{picked.length === 1 ? '' : 's'}?</DialogTitle><DialogDescription>Their recordings, transcripts and scores are deleted too. Runs still in progress are kept. This cannot be undone.</DialogDescription></DialogHeader>
                <DialogFooter><Button variant="outline" onClick={() => setConfirmDel(false)}>Cancel</Button><Button variant="destructive" disabled={deleting} onClick={async () => {
                  setDeleting(true); const r = await deleteRuns(picked); setDeleting(false);
                  if (!r.ok) { toast.error(r.error); return; }
                  toast.success(r.data ?? 'Deleted'); setPicked([]); setConfirmDel(false); router.refresh();
                }}>{deleting ? 'Deleting…' : 'Delete'}</Button></DialogFooter>
              </DialogContent>
            </Dialog>
          )}
          <Button className={picked.length ? '' : 'ml-auto'} variant={comparable ? 'default' : 'outline'} disabled={!comparable} title={picked.length === 2 && !comparable ? 'Both runs need a score to compare' : undefined} onClick={() => router.push(`/compare?a=${picked[0]}&b=${picked[1]}`)}><Waypoints /> Compare{picked.length === 2 ? '' : ` ${Math.min(picked.length, 2)}/2`}</Button>
        </div>

        <Card className="py-0">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="w-10" /><TableHead>Call</TableHead><TableHead>Suite</TableHead><TableHead>Status</TableHead>
                <TableHead>Started</TableHead><TableHead className="text-right">Length</TableHead><TableHead className="text-right">p50</TableHead><TableHead className="text-right">Cost</TableHead><TableHead className="text-right">Score</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {view.length === 0 && <TableRow><TableCell colSpan={9} className="py-16 text-center text-muted-foreground">{ALL_RUNS.length ? 'No runs match these filters.' : <>No runs yet. <Link href="/run" className="text-primary underline">Start the first one</Link>.</>}</TableCell></TableRow>}
              {view.map((r) => {
                const t = agent(r.tester); const g = agent(r.target);
                return (
                  <TableRow key={r.id} data-state={picked.includes(r.id) ? 'selected' : undefined} className="cursor-pointer" onClick={() => router.push(`/runs/${r.id}`)}>
                    <TableCell onClick={(e) => e.stopPropagation()}><Checkbox aria-label={`Select run ${r.id}`} checked={picked.includes(r.id)} onCheckedChange={() => toggle(r.id)} /></TableCell>
                    <TableCell>
                      <div className="flex flex-wrap items-center gap-1.5 font-medium"><span className="text-tester">{t.name}</span><span className="text-muted-foreground">→</span><span className="text-target">{g.name}</span></div>
                      <div className="mt-1 flex items-center gap-1.5 text-xs text-muted-foreground"><span className="font-mono">{r.id.slice(0, 8)}</span><PlatformBadge id={t.platform} /><PlatformBadge id={g.platform} /><span className="font-mono">{r.version}</span></div>
                    </TableCell>
                    <TableCell className="text-sm">{suite(r.suite).name}</TableCell>
                    <TableCell><StatusBadge status={r.status} coverage={r.coverage} /></TableCell>
                    <TableCell className="whitespace-nowrap text-muted-foreground">{r.started}</TableCell>
                    <TableCell className="text-right font-mono tabular-nums">{r.duration}</TableCell>
                    <TableCell className="text-right font-mono text-xs tabular-nums">{r.p50 ? `${r.p50} ms` : '—'}</TableCell>
                    <TableCell className="text-right tabular-nums">${r.cost.toFixed(2)}</TableCell>
                    <TableCell className="text-right">
                      {r.score === undefined ? <span className="text-muted-foreground">—</span>
                        : <span className={cn('inline-flex min-w-11 justify-center rounded-full px-2.5 py-0.5 text-sm font-semibold tabular-nums', r.score >= 85 ? 'bg-ok/15 text-ok' : r.score >= 65 ? 'bg-primary/10 text-primary' : 'bg-destructive/10 text-destructive')}>{r.score}</span>}
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </Card>
        <div className="flex items-center justify-between gap-2 text-sm">
          <span className="text-muted-foreground">{rows.length} runs · page {page + 1} of {pages}</span>
          <div className="flex gap-2">
            <Button variant="outline" size="sm" disabled={page === 0} onClick={() => setPage((p) => p - 1)}>Previous</Button>
            <Button variant="outline" size="sm" disabled={page >= pages - 1} onClick={() => setPage((p) => p + 1)}>Next</Button>
          </div>
        </div>
      </div>
    </>
  );
}
