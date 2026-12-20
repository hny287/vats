'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { Search } from 'lucide-react';
import { PageHeader } from '@/components/vats/page-header';
import { ConnStatus } from '@/components/vats/bits';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from '@/components/ui/sheet';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';

export type JudgeCall = { id: string; run: string; ts: number; criterion: string; caseKey: string | null; model: string; ms: number; level?: number; confidence?: number; inputTokens: number | null; outputTokens: number | null; error?: string; prompt?: string; output?: unknown };

export function Traces({ calls }: { calls: JudgeCall[] }) {
  const sp = useSearchParams();
  const router = useRouter();
  const [q, setQ] = useState('');
  const open = calls.find((c) => c.id === sp.get('t'));
  const rows = calls.filter((c) => !q || `${c.criterion} ${c.run} ${c.model} ${c.caseKey}`.toLowerCase().includes(q.toLowerCase()));
  const tokens = calls.reduce((a, c) => a + (c.inputTokens ?? 0) + (c.outputTokens ?? 0), 0);
  const avg = calls.length ? calls.reduce((a, c) => a + c.ms, 0) / calls.length : 0;

  return (
    <>
      <PageHeader title="Traces" description="Every model call behind a run: the judge, the run summary and the case splitter. What each was asked, what it answered, tokens and timing." />
      <div className="grid gap-6 p-4 md:p-8">
        <div className="grid grid-cols-2 gap-4 xl:grid-cols-4">
          {[['Model calls', `${calls.length}`], ['Tokens', tokens.toLocaleString('en-US')], ['Average time', `${(avg / 1000).toFixed(1)} s`], ['Errors', `${calls.filter((c) => c.error).length}`]].map(([k, v]) => (
            <Card key={k} className="gap-1 py-4"><CardContent className="grid gap-1"><span className="text-xs text-muted-foreground">{k}</span><span className="font-heading text-2xl font-light tabular-nums">{v}</span></CardContent></Card>
          ))}
        </div>
        <div className="relative w-full sm:w-72"><Search className="absolute top-2.5 left-2.5 size-4 text-muted-foreground" /><Input className="pl-8" placeholder="Filter by call, run or model" value={q} onChange={(e) => setQ(e.target.value)} /></div>
        <Card className="py-0">
          <Table>
            <TableHeader><TableRow><TableHead>Call</TableHead><TableHead>Case</TableHead><TableHead>Run</TableHead><TableHead>Model</TableHead><TableHead>Status</TableHead><TableHead className="text-right">Level</TableHead><TableHead className="text-right">Confidence</TableHead><TableHead className="text-right">Tokens</TableHead><TableHead className="text-right">Time</TableHead></TableRow></TableHeader>
            <TableBody>
              {rows.length === 0 && <TableRow><TableCell colSpan={9} className="py-12 text-center text-muted-foreground">No model calls yet. They appear once a run is scored with a judge model configured on Scorer models.</TableCell></TableRow>}
              {rows.map((c) => (
                <TableRow key={c.id} className="cursor-pointer" onClick={() => router.replace(`/traces?t=${c.id}`)}>
                  <TableCell>{c.criterion}</TableCell>
                  <TableCell className="font-mono text-xs">{c.caseKey ?? 'call'}</TableCell>
                  <TableCell className="font-mono text-xs"><Link href={`/runs/${c.run}`} onClick={(e) => e.stopPropagation()} className="hover:underline">{c.run.slice(0, 8)}</Link></TableCell>
                  <TableCell className="text-xs">{c.model}</TableCell>
                  <TableCell><ConnStatus status={c.error ? 'error' : 'ok'} label={c.error ? 'error' : 'ok'} /></TableCell>
                  <TableCell className="text-right tabular-nums">{c.level ?? '—'}</TableCell>
                  <TableCell className="text-right tabular-nums">{c.confidence?.toFixed(2) ?? '—'}</TableCell>
                  <TableCell className="text-right tabular-nums">{(c.inputTokens ?? 0) + (c.outputTokens ?? 0) || '—'}</TableCell>
                  <TableCell className="text-right tabular-nums">{(c.ms / 1000).toFixed(1)} s</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </Card>
      </div>
      <Sheet open={!!open} onOpenChange={(o) => !o && router.replace('/traces')}>
        <SheetContent className="w-full overflow-y-auto sm:max-w-2xl">
          {open && (
            <>
              <SheetHeader><SheetTitle>{open.criterion}{open.caseKey ? ` · ${open.caseKey}` : ''}</SheetTitle><SheetDescription>Run {open.run.slice(0, 8)} · {open.model} · {(open.ms / 1000).toFixed(1)} s · {open.inputTokens ?? '—'} in, {open.outputTokens ?? '—'} out</SheetDescription></SheetHeader>
              <div className="grid gap-6 px-4 pb-6">
                {open.error && <p className="text-sm text-destructive">{open.error}</p>}
                <div className="grid gap-2"><h3 className="text-sm font-semibold">What the model was asked</h3><pre className="max-h-96 overflow-auto rounded-md bg-muted p-3 font-mono text-xs whitespace-pre-wrap">{open.prompt ?? 'Not stored for this call.'}</pre></div>
                <div className="grid gap-2"><h3 className="text-sm font-semibold">What it answered</h3><pre className="overflow-auto rounded-md bg-muted p-3 font-mono text-xs whitespace-pre-wrap">{open.output ? JSON.stringify(open.output, null, 2) : '—'}</pre></div>
              </div>
            </>
          )}
        </SheetContent>
      </Sheet>
    </>
  );
}
