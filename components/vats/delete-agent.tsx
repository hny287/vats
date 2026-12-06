'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { toast } from 'sonner';
import { Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { deleteItem, deleteUsage } from '@/lib/server/actions';

type Kind = 'agent' | 'suite' | 'sheet' | 'batch' | 'run';
const HOME: Record<Kind, string> = { agent: '/agents', suite: '/suites', sheet: '/sheets', batch: '/batches', run: '/runs' };

/** Delete with a confirmation that says what goes with it. `platformLabel` adds the "also delete on the platform" option (agents). */
export function DeleteButton({ kind, id, name, platformLabel }: { kind: Kind; id: string; name: string; platformLabel?: string }) {
  const router = useRouter();
  const [open, setOpen] = useState(false), [usage, setUsage] = useState<{ runs: number; batches: number; live: boolean } | null>(null);
  const [onPlatform, setOnPlatform] = useState(false), [busy, setBusy] = useState(false);
  const plural = (n: number, w: string) => `${n} ${w}${n === 1 ? '' : w.endsWith('h') ? 'es' : 's'}`;
  const what = usage === null ? 'Checking what uses it…'
    : usage.live ? 'A run that uses it is still going. Stop that run first.'
    : kind === 'run' ? 'Its recordings, transcript and scores are deleted too. This cannot be undone.'
    : usage.runs || usage.batches ? `Used by ${[usage.runs ? plural(usage.runs, 'run') : '', usage.batches ? plural(usage.batches, 'batch') : ''].filter(Boolean).join(' and ')}. Those are deleted too, with their recordings and scores. This cannot be undone.`
    : 'Nothing uses it. This cannot be undone.';
  return (
    <Dialog open={open} onOpenChange={(o) => { setOpen(o); setOnPlatform(false); if (o) { setUsage(null); void deleteUsage(kind, id).then((r) => r.ok && setUsage(r.data ?? null)); } }}>
      <DialogTrigger asChild><Button variant="ghost" size="sm" className="text-destructive! hover:bg-destructive/10"><Trash2 /> Delete</Button></DialogTrigger>
      <DialogContent className="sm:max-w-md">
        <DialogHeader><DialogTitle>Delete {name}?</DialogTitle><DialogDescription>{what}</DialogDescription></DialogHeader>
        {platformLabel && (
          <label className="flex items-start gap-3 border p-3 text-sm">
            <Checkbox checked={onPlatform} onCheckedChange={(v) => setOnPlatform(!!v)} className="mt-0.5" />
            <span className="grid gap-0.5"><span className="font-medium">Also delete it on {platformLabel}</span><span className="text-xs text-muted-foreground">Off: only removed from VATS; it stays on {platformLabel}.</span></span>
          </label>
        )}
        <DialogFooter>
          <Button variant="outline" onClick={() => setOpen(false)}>Cancel</Button>
          <Button variant="destructive" disabled={busy || usage === null || usage.live} onClick={async () => {
            setBusy(true); const r = await deleteItem({ kind, id, alsoOnPlatform: onPlatform }); setBusy(false);
            if (!r.ok) { toast.error(r.error); return; }
            toast.success(r.data ?? 'Deleted'); setOpen(false); router.push(HOME[kind]); router.refresh();
          }}>{busy ? 'Deleting…' : 'Delete'}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
