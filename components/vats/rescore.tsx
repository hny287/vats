'use client';

import { useData } from '@/components/vats/data-context';
import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { toast } from 'sonner';
import { Loader2, RefreshCw } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { rescoreRun } from '@/lib/server/actions';

export type Rescore = { id: string; reason: string; status: string; prev: number | null; next: number | null; error: string | null; at: string; by: string };

export function RescoreButton({ runId, busy }: { runId: string; busy: boolean }) {
  const router = useRouter();
  const [open, setOpen] = useState(false), [reason, setReason] = useState(''), [sending, setSending] = useState(false);
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild><Button variant="outline" size="sm" disabled={busy}>{busy ? <><Loader2 className="animate-spin" /> Rescoring…</> : <><RefreshCw /> Rescore</>}</Button></DialogTrigger>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader><DialogTitle>Score this run again</DialogTitle><DialogDescription>Uses what the run stored: the recordings, speech timing, case markers and each side&apos;s transcript fetched again from the platform. The judge gets your reason and re-checks what it points at; the rubric and transcript evidence still decide.</DialogDescription></DialogHeader>
        <div className="grid gap-2">
          <Label htmlFor="why">Why rescore?</Label>
          <Textarea id="why" rows={4} maxLength={2000} value={reason} onChange={(e) => setReason(e.target.value)} placeholder="e.g. Case c2 was scored 'not met', but at 3:20 the agent did offer a callback, which is what the case expects. Re-check c2's outcome." />
          <p className="text-xs text-muted-foreground">Kept with the run, with the score before and after. Judge calls cost a few cents on your scorer LLM.</p>
        </div>
        <DialogFooter><Button disabled={sending || reason.trim().length < 10} onClick={async () => {
          setSending(true); const r = await rescoreRun({ runId, reason }); setSending(false);
          if (!r.ok) { toast.error(r.error); return; }
          toast.success('Rescore queued', { description: 'The report updates when it is done.' }); setOpen(false); setReason(''); router.refresh();
        }}>{sending ? 'Queuing…' : 'Rescore'}</Button></DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export function RescoreHistory({ items }: { items: Rescore[] }) {
  const { when } = useData();
  const router = useRouter();
  const pending = items.some((r) => r.status === 'queued' || r.status === 'running');
  useEffect(() => { if (!pending) return; const t = setInterval(() => router.refresh(), 3000); return () => clearInterval(t); }, [pending, router]);
  if (!items.length) return null;
  return (
    <Card>
      <CardHeader><CardTitle>Rescores</CardTitle><CardDescription>Each rescore keeps the reason it was asked for and the score before and after.</CardDescription></CardHeader>
      <CardContent className="grid gap-3">
        {items.map((r) => (
          <div key={r.id} className="grid gap-1 rounded-md border p-3 text-sm">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs text-muted-foreground">{r.by} · {when(r.at)}</span>
              <span className="font-medium tabular-nums">{r.status === 'done' ? `${r.prev ?? '—'} → ${r.next ?? '—'}` : r.status === 'error' ? <span className="text-destructive">failed</span> : <span className="flex items-center gap-1 text-muted-foreground"><Loader2 className="size-3.5 animate-spin" /> {r.status}</span>}</span>
            </div>
            <p className="whitespace-pre-wrap">{r.reason}</p>
            {r.error && <p className="text-xs text-destructive">{r.error}</p>}
          </div>
        ))}
      </CardContent>
    </Card>
  );
}
