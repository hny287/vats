'use client';

import { useRouter } from 'next/navigation';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { stopBatch } from '@/lib/server/actions';

export function StopBatchButton({ id }: { id: string }) {
  const router = useRouter();
  return (
    <Dialog>
      <DialogTrigger asChild><Button variant="destructive">Stop all calls</Button></DialogTrigger>
      <DialogContent>
        <DialogHeader><DialogTitle>Stop all calls in this batch?</DialogTitle><DialogDescription>Waiting calls never start. Calls in progress end now, and what was recorded is scored.</DialogDescription></DialogHeader>
        <DialogFooter>
          <DialogClose asChild><Button variant="outline">Keep going</Button></DialogClose>
          <DialogClose asChild><Button variant="destructive" onClick={async () => { const r = await stopBatch(id); if (r.ok) { toast('Stopping all calls…'); router.refresh(); } else toast.error(r.error); }}>Stop all calls</Button></DialogClose>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
