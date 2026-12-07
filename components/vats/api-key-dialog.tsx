'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { toast } from 'sonner';
import { KeyRound } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Checkbox } from '@/components/ui/checkbox';
import { API_KEY_PERMISSIONS, RESOURCES, type Resource } from '@/lib/permissions';
import { createApiKey } from '@/lib/server/actions';

/** New API key: a name and what it may do. The key itself is handed back to the page to show once. */
export function ApiKeyDialog({ onCreated }: { onCreated: (key: string) => void }) {
  const router = useRouter();
  const [open, setOpen] = useState(false), [name, setName] = useState(''), [busy, setBusy] = useState(false);
  const [perms, setPerms] = useState<Record<string, string[]>>({ run: ['read', 'create'], agent: ['read'], suite: ['read'], sheet: ['read'] });
  const [days, setDays] = useState(''), [perHour, setPerHour] = useState('');
  const toggle = (r: string, a: string, on: boolean) => setPerms((p) => ({ ...p, [r]: on ? [...(p[r] ?? []), a] : (p[r] ?? []).filter((x) => x !== a) }));
  return (
    <Dialog open={open} onOpenChange={(o) => { setOpen(o); if (!o) setName(''); }}>
      <DialogTrigger asChild><Button className="justify-self-start"><KeyRound /> New API key</Button></DialogTrigger>
      <DialogContent className="sm:max-w-xl">
        <DialogHeader><DialogTitle>New API key</DialogTitle><DialogDescription>For the public API at /api/v1. The key is shown once after you create it.</DialogDescription></DialogHeader>
        <div className="grid gap-4">
          <div className="grid gap-2"><Label htmlFor="kn">Name</Label><Input id="kn" value={name} onChange={(e) => setName(e.target.value)} placeholder="GitHub Actions" /></div>
          <div className="grid gap-2"><Label>Can</Label>
            <div className="grid gap-2 border p-3">
              {(Object.entries(API_KEY_PERMISSIONS) as [Resource, string[]][]).map(([r, acts]) => (
                <div key={r} className="grid gap-1.5 sm:grid-cols-[8rem_1fr]">
                  <span className="text-sm font-medium">{RESOURCES[r].label}</span>
                  <div className="flex flex-wrap gap-x-4 gap-y-1">{acts.map((a) => (
                    <label key={a} className="flex items-center gap-2 text-sm" title={(RESOURCES[r].actions as Record<string, string>)[a]}>
                      <Checkbox checked={perms[r]?.includes(a) ?? false} onCheckedChange={(v) => toggle(r, a, !!v)} /> {a}
                    </label>))}</div>
                </div>
              ))}
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="grid gap-2"><Label htmlFor="kd">Expires after (days)</Label><Input id="kd" type="number" min={1} max={3650} value={days} onChange={(e) => setDays(e.target.value)} placeholder="Never" /></div>
            <div className="grid gap-2"><Label htmlFor="kh">Requests per hour</Label><Input id="kh" type="number" min={1} value={perHour} onChange={(e) => setPerHour(e.target.value)} placeholder="No limit" /></div>
          </div>
        </div>
        <DialogFooter><Button disabled={busy || !name.trim()} onClick={async () => {
          setBusy(true); const r = await createApiKey({ name, permissions: perms, expiresInDays: Number(days) || null, perHour: Number(perHour) || null }); setBusy(false);
          if (!r.ok) { toast.error(r.error); return; }
          onCreated(String(r.data)); setOpen(false); router.refresh();
        }}>{busy ? 'Creating…' : 'Create key'}</Button></DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
