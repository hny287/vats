'use client';

import { useState } from 'react';
import { toast } from 'sonner';
import { ArrowRight, Box, Cloud, Copy, Plus, Server, Star } from 'lucide-react';
import { PageHeader } from '@/components/vats/page-header';
import { ConnStatus } from '@/components/vats/bits';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { cn } from '@/lib/utils';
import { KINDS, type Adapter, type KindId } from '@/lib/registry';
import { setComponentDefault, testModel } from '@/lib/server/actions';
import Link from 'next/link';
import { useRouter } from 'next/navigation';

const PIPE: KindId[] = ['platform', 'room', 'vad', 'stt', 'llm', 'storage', 'notify'];
const SRC = { 'built-in': Box, cloud: Cloud, 'local container': Server };
// Where each kind is really set up. Kinds without a page yet have no Configure button.
const CONFIG: Partial<Record<Adapter['kind'], string>> = { platform: '/platforms', llm: '/providers', stt: '/providers', room: '/rooms', notify: '/settings' };
function ModelTest({ id }: { id: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  return <Button size="sm" variant="outline" disabled={busy} onClick={async () => { setBusy(true); const r = await testModel(id); setBusy(false); if (r.ok) toast.success(r.data ?? 'Test passed'); else toast.error(r.error); router.refresh(); }}>{busy ? 'Testing…' : 'Test'}</Button>;
}
const stat = (s: Adapter['status']) => (s === 'active' ? 'ok' : s === 'failing' ? 'error' : 'untested') as 'ok' | 'error' | 'untested';

function AddAdapter({ kind }: { kind?: KindId }) {
  const router = useRouter();
  const [k, setK] = useState<KindId>(kind ?? 'stt');
  const [name, setName] = useState('');
  const meta = KINDS.find((x) => x.id === k)!;
  const slug = (name || 'my-adapter').toLowerCase().replace(/[^a-z0-9]+/g, '-');
  return (
    <Dialog>
      <DialogTrigger asChild><Button size={kind ? 'sm' : 'default'} variant={kind ? 'outline' : 'default'}><Plus /> Add {kind ? 'adapter' : 'component'}</Button></DialogTrigger>
      <DialogContent className="sm:max-w-2xl">
        <DialogHeader><DialogTitle>Add a component</DialogTitle><DialogDescription>A component is code: one file implementing the interface, registered in one place. Once deployed it shows up here to configure and switch to. Nothing else in the app changes.</DialogDescription></DialogHeader>
        <div className="grid gap-2"><Label>Kind</Label>
          <Select value={k} onValueChange={(v) => setK(v as KindId)}><SelectTrigger className="w-full"><SelectValue /></SelectTrigger><SelectContent>{KINDS.map((x) => <SelectItem key={x.id} value={x.id}>{x.label}</SelectItem>)}</SelectContent></Select>
        </div>
        <div className="grid gap-3"></div>
        <DialogFooter><DialogClose asChild><Button variant="outline">Close</Button></DialogClose></DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export function ComponentsView({ initial }: { initial: Adapter[] }) {
  const router = useRouter();
  const [items, setItems] = useState(initial);
  const [swap, setSwap] = useState<Adapter | null>(null);
  const def = (k: KindId) => items.find((a) => a.kind === k && a.isDefault);
  const doSwap = async (a: Adapter) => { const res = await setComponentDefault(a.id); if (!res.ok) { toast.error(res.error); return; } router.refresh(); setItems((xs) => xs.map((x) => (x.kind === a.kind ? { ...x, isDefault: x.id === a.id, status: x.id === a.id ? 'active' : x.status === 'active' && x.isDefault ? 'available' : x.status } : x))); toast.success(`${a.name} is now the default`, { description: 'New runs use it. Past runs keep their snapshot.' }); };

  return (
    <>
      <PageHeader title="Components" description="Every part of the engine is swappable: platform connectors, room server, VAD, speech to text, LLM, storage and notifications. Swap one and nothing else changes." actions={<AddAdapter />} />
      <div className="grid gap-6 p-4 md:p-8">
        <Card>
          <CardHeader><CardTitle>What a run uses right now</CardTitle><CardDescription>Click a step to jump to it. VAD and STT run on each side&apos;s track separately.</CardDescription></CardHeader>
          <CardContent className="flex flex-wrap items-stretch gap-2">
            {PIPE.map((k, i) => {
              // Platforms have no default (each agent picks its own): show the ones with a working connection.
              const live = k === 'platform' || k === 'notify' ? items.filter((x) => x.kind === k && x.status === 'active') : [];
              const a = k === 'platform' || k === 'notify' ? (live.length ? { ...live[0], name: live.map((x) => x.name).join(', ') } : undefined) : def(k); const meta = KINDS.find((x) => x.id === k)!;
              return (
                <div key={k} className="flex items-center gap-2">
                  <a href={`#${k}`} className="grid min-w-36 gap-1 rounded-md border p-3 hover:bg-muted">
                    <span className="text-xs text-muted-foreground">{meta.label}</span>
                    <span className="text-sm font-medium">{a?.name ?? 'none'}</span>
                    {a && <ConnStatus status={stat(a.status)} label={a.source} />}
                  </a>
                  {i < PIPE.length - 1 && <ArrowRight className="size-4 shrink-0 text-muted-foreground" />}
                </div>
              );
            })}
          </CardContent>
        </Card>

        {KINDS.map((k) => (
          <section key={k.id} id={k.id} className="grid scroll-mt-4 gap-3">
            <div className="flex flex-wrap items-end justify-between gap-2">
              <div><h2 className="text-lg font-semibold">{k.label}</h2><p className="text-sm text-muted-foreground">{k.what} Interface: <code className="font-mono text-xs">{k.iface}</code></p></div>
              <AddAdapter kind={k.id} />
            </div>
            <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
              {items.filter((a) => a.kind === k.id).map((a) => {
                const Icon = SRC[a.source];
                return (
                  <Card key={a.id} className={cn('gap-3 py-4', a.isDefault && 'ring-2 ring-foreground')}>
                    <CardContent className="grid gap-2">
                      <div className="flex items-start justify-between gap-2"><span className="font-medium">{a.name}</span>{a.isDefault && <Badge className="gap-1"><Star className="size-3" /> default</Badge>}</div>
                      <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground"><Icon className="size-3.5" />{a.source}<span>· {/^[0-9]/.test(a.version) ? `v${a.version}` : a.version}</span></div>
                      <ConnStatus status={stat(a.status)} label={a.status} />
                      <span className="text-xs text-muted-foreground">In use: {a.usedBy}</span>
                      {a.note && <span className={cn('text-xs', a.status === 'failing' ? 'text-destructive' : 'text-muted-foreground')}>{a.note}</span>}
                      <div className="flex flex-wrap gap-1.5 pt-1">
                        {!a.isDefault && k.id !== 'platform' && k.id !== 'notify' && <Button size="sm" variant="outline" onClick={() => setSwap(a)} disabled={a.status === 'not configured'}>Set as default</Button>}
                        {a.id.startsWith('model:') && <ModelTest id={a.id.slice(6)} />}
                        {CONFIG[k.id] && <Button size="sm" variant="ghost" asChild><Link href={CONFIG[k.id]!}>Configure</Link></Button>}
                      </div>
                    </CardContent>
                  </Card>
                );
              })}
            </div>
          </section>
        ))}
      </div>
      <Dialog open={!!swap} onOpenChange={(o) => !o && setSwap(null)}>
        <DialogContent>
          {swap && (
            <>
              <DialogHeader><DialogTitle>Make {swap.name} the default?</DialogTitle><DialogDescription>Replaces {def(swap.kind)?.name} for new runs.</DialogDescription></DialogHeader>
              <ul className="list-disc pl-5 text-sm text-muted-foreground">
                <li>Runs started from now use {swap.name}.</li>
                <li>Past runs keep the snapshot they were scored with, so old reports don&apos;t change.</li>
                <li>Sheets that picked a specific {KINDS.find((k) => k.id === swap.kind)?.label.toLowerCase()} keep their own choice.</li>
                {swap.source === 'local container' && <li>The container starts on this server before the first run that needs it.</li>}
              </ul>
              <DialogFooter><DialogClose asChild><Button variant="outline">Cancel</Button></DialogClose><DialogClose asChild><Button onClick={() => doSwap(swap)}>Make default</Button></DialogClose></DialogFooter>
            </>
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}
