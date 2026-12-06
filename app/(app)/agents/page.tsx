'use client';

import { useState } from 'react';
import Link from 'next/link';
import { toast } from 'sonner';
import { Download, Plus, Webhook } from 'lucide-react';
import { PageHeader } from '@/components/vats/page-header';
import { PlatformBadge, ScoreNumber } from '@/components/vats/bits';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Checkbox } from '@/components/ui/checkbox';
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { platform, type Agent } from '@/lib/mock';
import { useData } from '@/components/vats/data-context';
import { addCustomTarget, importTargets, listRemoteAgents } from '@/lib/server/actions';
import { useRouter } from 'next/navigation';
import { kpis } from '@/lib/data';
import { stability, testerStats } from '@/lib/insights';
import { Card as KCard, CardContent as KContent } from '@/components/ui/card';

function ImportDialog() {
  const { connections } = useData();
  const router = useRouter();
  const importable = connections.filter((c) => c.platform !== 'custom');
  const [conn, setConn] = useState(importable[0]?.id ?? '');
  const [open, setOpen] = useState(false);
  const [list, setList] = useState<{ id: string; name: string; updated: string; imported: boolean }[] | null>(null);
  const [error, setError] = useState(''), [busy, setBusy] = useState(false);
  const [picked, setPicked] = useState<string[]>([]);
  const [as, setAs] = useState<'target' | 'tester'>('target');
  const load = async (id: string) => {
    setList(null); setError(''); setPicked([]);
    if (!id) return;
    const r = await listRemoteAgents(id);
    if (r.ok) setList(r.data ?? []); else setError(r.error);
  };
  return (
    <Dialog open={open} onOpenChange={(o) => { setOpen(o); if (o) void load(conn); }}>
      <DialogTrigger asChild><Button variant="outline"><Download /> Import agents</Button></DialogTrigger>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader><DialogTitle>Import agents</DialogTitle><DialogDescription>Listed live from the platform. We only read them; nothing on the platform changes.</DialogDescription></DialogHeader>
        {importable.length === 0 ? <p className="text-sm text-muted-foreground">Add a platform connection first, on the Platforms page.</p> : (
          <>
            <div className="grid gap-2">
              <Label>Import as</Label>
              <div role="radiogroup" className="grid grid-cols-2 gap-2">
                {([['target', 'Target', 'The agent under test.'], ['tester', 'Tester', 'Calls the target. Briefed with the test cases at each run.']] as const).map(([v, l, h]) => (
                  <button key={v} type="button" role="radio" aria-checked={as === v} onClick={() => setAs(v)} className={`grid gap-0.5 rounded-md border p-2 text-left ${as === v ? 'border-foreground ring-1 ring-foreground' : 'hover:bg-muted'}`}><span className="text-sm font-medium">{l}</span><span className="text-xs text-muted-foreground">{h}</span></button>
                ))}
              </div>
              {as === 'tester' && <p className="text-xs text-muted-foreground">Your assistant stays as it is on the platform. For each run we add the test cases to its prompt and the start_case/end_case tools, for that call only.</p>}
            </div>
            <div className="grid gap-2">
              <Label>Platform connection</Label>
              <Select value={conn} onValueChange={(v) => { setConn(v); void load(v); }}>
                <SelectTrigger className="w-full"><SelectValue /></SelectTrigger>
                <SelectContent>{importable.map((c) => <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>)}</SelectContent>
              </Select>
            </div>
            {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
            {!error && !list && <p className="text-sm text-muted-foreground">Loading agents from the platform…</p>}
            {list && list.length === 0 && <p className="text-sm text-muted-foreground">No agents on this account.</p>}
            {list && list.length > 0 && (
              <ul className="grid max-h-64 gap-1 overflow-auto rounded-md border p-2">
                {list.map((r) => (
                  <li key={r.id}>
                    <label className="flex items-center gap-3 rounded-md p-2 hover:bg-muted">
                      <Checkbox checked={picked.includes(r.id)} onCheckedChange={(v) => setPicked((p) => (v ? [...p, r.id] : p.filter((x) => x !== r.id)))} />
                      <span className="grid flex-1"><span className="text-sm font-medium">{r.name}</span><span className="font-mono text-xs text-muted-foreground">{r.id}{r.updated ? ` · updated ${r.updated.slice(0, 10)}` : ''}</span></span>
                      {r.imported && <span className="text-xs text-muted-foreground">imported, refreshes</span>}
                    </label>
                  </li>
                ))}
              </ul>
            )}
          </>
        )}
        <DialogFooter>
          <Button disabled={!picked.length || busy} onClick={async () => { setBusy(true); const r = await importTargets(conn, picked, as); setBusy(false); if (!r.ok) { toast.error(r.error); return; } toast.success(`Imported ${r.data} ${as}${r.data === 1 ? '' : 's'}`); setOpen(false); router.refresh(); }}>{busy ? 'Importing…' : `Import ${picked.length || ''}`}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function CustomDialog() {
  const router = useRouter();
  const [name, setName] = useState(''), [url, setUrl] = useState(''), [token, setToken] = useState(''), [open, setOpen] = useState(false), [busy, setBusy] = useState(false);
  const save = async () => {
    setBusy(true);
    const r = await addCustomTarget({ name, url, token });
    setBusy(false);
    if (!r.ok) { toast.error(r.error); return; }
    toast.success('Custom target added'); setOpen(false); setName(''); setUrl(''); setToken(''); router.refresh();
  };
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild><Button variant="outline"><Webhook /> Custom endpoint</Button></DialogTrigger>
      <DialogContent>
        <DialogHeader><DialogTitle>Add a custom target</DialogTitle><DialogDescription>Any agent that speaks our WebSocket contract: PCM16 mono at 16 kHz in both directions, plus JSON control messages.</DialogDescription></DialogHeader>
        <div className="grid gap-3">
          <div className="grid gap-2"><Label htmlFor="cn">Name</Label><Input id="cn" value={name} onChange={(e) => setName(e.target.value)} placeholder="In-house IVR replacement" /></div>
          <div className="grid gap-2"><Label htmlFor="cu">WebSocket URL</Label><Input id="cu" value={url} onChange={(e) => setUrl(e.target.value)} placeholder="wss://agent.example.com/vats" /></div>
          <div className="grid gap-2"><Label htmlFor="ct">Bearer token (optional, stored encrypted)</Label><Input id="ct" type="password" value={token} onChange={(e) => setToken(e.target.value)} autoComplete="off" /></div>
        </div>
        <DialogFooter><Button disabled={busy || !name || !url} onClick={save}>{busy ? 'Saving…' : 'Add target'}</Button></DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function AgentTable({ rows, tester }: { rows: Agent[]; tester?: boolean }) {
  const { agent, runs, coverage } = useData();
  return (
    <Card className="py-0">
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Name</TableHead><TableHead>Platform</TableHead>
            {tester
              ? <><TableHead>Voice · model</TableHead><TableHead className="text-right">Runs</TableHead><TableHead className="text-right">Markers sent</TableHead><TableHead className="text-right">Avg session</TableHead><TableHead className="text-right">Target avg</TableHead><TableHead>Hardest on</TableHead></>
              : <><TableHead>Session</TableHead><TableHead className="text-right">Runs 7d</TableHead><TableHead className="text-right">p50</TableHead><TableHead className="text-right">Stability</TableHead><TableHead className="text-right">Avg 7d</TableHead></>}
            <TableHead>Fetched</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {rows.map((a) => {
            const ts = tester ? testerStats(a.id, runs, coverage) : null;
            const k = tester ? null : kpis(a.id, runs).now;
            const st = tester ? null : stability(a.id, runs);
            return (
              <TableRow key={a.id} className="relative">
                <TableCell><Link href={`/agents/${a.id}`} className="font-medium after:absolute after:inset-0 hover:underline">{a.name}</Link><div className="font-mono text-xs text-muted-foreground">{a.remoteId}</div></TableCell>
                <TableCell><PlatformBadge id={a.platform} /></TableCell>
                {ts ? (
                  <>
                    <TableCell className="text-sm">{a.voice}<div className="font-mono text-xs text-muted-foreground">{a.model}</div></TableCell>
                    <TableCell className="text-right tabular-nums">{ts.runs}</TableCell>
                    <TableCell className={`text-right tabular-nums ${(ts.markers ?? 100) < 92 ? 'text-warn' : ''}`}>{ts.markers === null ? '—' : `${ts.markers}%`}</TableCell>
                    <TableCell className="text-right tabular-nums">{ts.avgMinutes === null ? '—' : `${ts.avgMinutes} min`}</TableCell>
                    <TableCell className="text-right text-lg"><ScoreNumber value={ts.toughness ?? undefined} /></TableCell>
                    <TableCell className="text-sm">{ts.targets[0] ? <>{agent(ts.targets[0].target).name} <span className="text-muted-foreground">({ts.targets[0].avg})</span></> : '—'}</TableCell>
                  </>
                ) : (
                  <>
                    <TableCell className="text-sm">{a.reachable ? platform(a.platform).session : <span className="text-destructive">Not fetched yet</span>}</TableCell>
                    <TableCell className="text-right tabular-nums">{k?.runs}</TableCell>
                    <TableCell className="text-right font-mono text-xs tabular-nums">{k?.done ? `${k.p50} ms` : '—'}</TableCell>
                    <TableCell className="text-right tabular-nums">{st && st.spread ? `± ${st.spread}` : '—'}</TableCell>
                    <TableCell className="text-right text-lg"><ScoreNumber value={k?.done ? k.score : undefined} /></TableCell>
                  </>
                )}
                <TableCell className="text-muted-foreground">{a.fetched}</TableCell>
              </TableRow>
            );
          })}
        </TableBody>
      </Table>
    </Card>
  );
}

function Summary() {
  const { agents, agent, runs } = useData();
  const testers = agents.filter((a) => a.role === 'tester'), targets = agents.filter((a) => a.role === 'target');
  const items = [
    ['Testers', `${testers.length}`, `${new Set(testers.map((a) => a.platform)).size} platforms`],
    ['Targets', `${targets.length}`, `${targets.filter((a) => !a.reachable).length} not reachable`],
    ...(() => { const t = testers.map((a) => ({ a, v: testerStats(a.id, runs).toughness ?? 100, n: testerStats(a.id, runs).scored })).filter((x) => x.n).sort((x, y) => x.v - y.v)[0]; return [['Toughest tester', t?.a.name ?? '—', t ? `targets average ${t.v}` : 'no scored runs yet']]; })(),
    ...(() => { const st = targets.filter((t) => runs.filter((r) => r.target === t.id && r.score !== undefined).length > 1).map((t) => ({ t: t.id, s: stability(t.id, runs).spread })).sort((a, b) => a.s - b.s); if (!st.length) return [['Most stable target', '—', 'needs 2+ scored runs'], ['Least stable target', '—', 'needs 2+ scored runs']]; const name = (id: string) => agent(id).name; return [['Most stable target', name(st[0].t), `± ${st[0].s} between runs`], ['Least stable target', name(st[st.length - 1].t), `± ${st[st.length - 1].s} between runs`]]; })(),
  ];
  return (
    <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-5">
      {items.map(([k, v, h]) => <KCard key={k} className="gap-1 py-4"><KContent className="grid gap-1"><span className="text-xs text-muted-foreground">{k}</span><span className="truncate font-heading text-xl font-light">{v}</span><span className="text-xs text-muted-foreground">{h}</span></KContent></KCard>)}
    </div>
  );
}

export default function AgentsPage() {
  const { agents } = useData();
  return (
    <>
      <PageHeader title="Agents" description="Testers are created on their platform from here. Targets are imported read-only from wherever they live." />
      <div className="grid gap-6 p-4 md:p-8">
        <Summary />
        <Tabs defaultValue="testers">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <TabsList>
              <TabsTrigger value="testers">Testers <span className="ml-1 text-muted-foreground">{agents.filter((a) => a.role === 'tester').length}</span></TabsTrigger>
              <TabsTrigger value="targets">Targets <span className="ml-1 text-muted-foreground">{agents.filter((a) => a.role === 'target').length}</span></TabsTrigger>
            </TabsList>
            <div className="flex flex-wrap gap-2">
              <ImportDialog />
              <CustomDialog />
              <Button asChild><Link href="/agents/new"><Plus /> New tester</Link></Button>
            </div>
          </div>
          <TabsContent value="testers" className="mt-4"><AgentTable tester rows={agents.filter((a) => a.role === 'tester')} /></TabsContent>
          <TabsContent value="targets" className="mt-4"><AgentTable rows={agents.filter((a) => a.role === 'target')} /></TabsContent>
        </Tabs>
      </div>
    </>
  );
}
