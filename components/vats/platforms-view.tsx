'use client';

import { useState } from 'react';
import { toast } from 'sonner';
import { Plus, RefreshCw, Trash2 } from 'lucide-react';
import { PageHeader } from '@/components/vats/page-header';
import { ConnStatus } from '@/components/vats/bits';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from '@/components/ui/card';
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { PLATFORMS, platform, type Connection, type PlatformId, STATUS_LABEL } from '@/lib/mock';
import { useData } from '@/components/vats/data-context';
import { addConnection, deleteConnection, testConnection } from '@/lib/server/actions';
import { useRouter } from 'next/navigation';
import { connectionStats, type ApiStat } from '@/lib/insights';
import { BarsChart, TrendChart } from '@/components/vats/charts';
import { Progress } from '@/components/ui/progress';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { cn } from '@/lib/utils';

function AddDialog() {
  const router = useRouter();
  const [p, setP] = useState<PlatformId>('vapi');
  const [open, setOpen] = useState(false), [busy, setBusy] = useState(false);
  const submit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    setBusy(true);
    const r = await addConnection({ platform: p, name: String(f.get('name') ?? ''), credentials: Object.fromEntries(meta.fields.map((x) => [x.key, String(f.get(x.key) ?? '')])) });
    setBusy(false);
    if (!r.ok) { toast.error(r.error); return; }
    toast.success('Connection saved', { description: 'Keys are stored encrypted.' }); setOpen(false); router.refresh();
  };
  const meta = platform(p);
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild><Button><Plus /> Add connection</Button></DialogTrigger>
      <DialogContent>
        <form onSubmit={submit} className="grid gap-4">
        <DialogHeader><DialogTitle>Add a platform connection</DialogTitle><DialogDescription>Keys are encrypted at rest. They're used to fetch agents, create testers and start sessions through REST.</DialogDescription></DialogHeader>
        <div className="grid gap-3">
          <div className="grid gap-2"><Label>Platform</Label>
            <Select value={p} onValueChange={(v) => setP(v as PlatformId)}><SelectTrigger className="w-full"><SelectValue /></SelectTrigger>
              <SelectContent>{PLATFORMS.map((x) => <SelectItem key={x.id} value={x.id} disabled={!!x.unavailable}>{x.label}{x.primary ? ' · primary' : ''}{x.unavailable ? ' · not available' : ''}</SelectItem>)}</SelectContent>
            </Select>
          </div>
          <div className="grid gap-2"><Label htmlFor="n">Name</Label><Input id="n" name="name" placeholder={`${meta.label} · production`} /></div>
          {meta.fields.map((f) => <div key={f.key} className="grid gap-2"><Label htmlFor={f.key}>{f.label}</Label><Input id={f.key} name={f.key} required type={f.secret ? 'password' : 'text'} placeholder={f.placeholder} autoComplete="off" /></div>)}
          <p className="text-xs text-muted-foreground">Session: {meta.session}. {meta.tester ? 'Can host testers and targets.' : 'Targets only.'}</p>
        </div>
        <DialogFooter><Button type="submit" disabled={busy}>{busy ? 'Saving…' : 'Save connection'}</Button></DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function Detail({ conn, api }: { conn: Connection; api?: ApiStat }) {
  const { runs, agents } = useData();
  const s = connectionStats(conn, runs, agents, api);
  const fmt = (v: number | null, u: string) => (v === null ? '—' : `${v}${u}`);
  const tiles: [string, string, string, boolean?][] = [
    ['API calls, 24 h', String(api?.calls ?? 0), 'every call we made to this platform'], ['API latency p50 · p95', api?.p50 != null ? `${api.p50} · ${api.p95} ms` : '—', 'last 24 hours'],
    ['API error rate', fmt(s.errorRate, '%'), 'last 24 hours', (s.errorRate ?? 0) > 5], ['Session start', fmt(s.sessionStart, ' ms'), 'REST call until the session answers (p50)'],
    ['Sessions open now', String(s.sessionsNow), 'runs live on this connection'], ['Runs', String(s.runs), 'that used this connection'],
    ['Minutes used', `${s.minutes} min`, 'across those runs'], ['Status', conn.status === 'ok' ? 'connected' : conn.status === 'error' ? 'failing' : 'not tested', `tested ${conn.tested}`, conn.status === 'error'],
  ];
  return (
    <Card>
      <CardHeader><CardTitle>{s.conn.name}</CardTitle><CardDescription>{s.meta.label} · {s.meta.session} · {s.conn.agents} agents</CardDescription></CardHeader>
      <CardContent className="grid gap-6">
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          {tiles.map(([k, v, h, bad]) => <div key={k} className="grid gap-0.5 rounded-md border p-3"><span className="text-xs text-muted-foreground">{k}</span><span className={cn('font-heading text-xl font-light tabular-nums', bad && 'text-destructive')}>{v}</span><span className="text-xs text-muted-foreground">{h}</span></div>)}
        </div>
        {!api || api.calls === 0 ? (
          <p className="rounded-md border border-dashed p-4 text-sm text-muted-foreground">No API calls to this connection in the last 24 hours. Press Test, import an agent or run a test, and the charts fill in from real calls.</p>
        ) : (
          <>
            <div className="grid gap-6 xl:grid-cols-2">
              <div className="grid gap-2"><h3 className="text-sm font-semibold">API latency, last 24 hours</h3><TrendChart data={s.series} x="h" series={[{ key: 'p50', label: 'p50 (ms)', color: 'var(--chart-1)' }, { key: 'p95', label: 'p95 (ms)', color: 'var(--chart-3)' }]} /></div>
              <div className="grid gap-2"><h3 className="text-sm font-semibold">API calls and errors per hour</h3><BarsChart data={s.series} x="h" series={[{ key: 'calls', label: 'Calls', color: 'var(--chart-2)' }, { key: 'errors', label: 'Errors', color: 'var(--destructive)' }]} /></div>
            </div>
            <div className="grid gap-2"><h3 className="text-sm font-semibold">Recent API problems</h3>
              {s.recent.length === 0 ? <p className="text-sm text-muted-foreground">None in the last 24 hours.</p> : (
                <div className="rounded-md border"><Table><TableHeader><TableRow><TableHead>When</TableHead><TableHead>Operation</TableHead><TableHead>Status</TableHead><TableHead>What happened</TableHead></TableRow></TableHeader>
                  <TableBody>{s.recent.map((e) => <TableRow key={e.at + e.op}><TableCell className="whitespace-nowrap text-muted-foreground">{e.at.slice(11, 19)} UTC</TableCell><TableCell className="font-mono text-xs">{e.op}</TableCell><TableCell>{e.status ? <Badge variant={e.status >= 500 || e.status === 401 ? 'destructive' : 'secondary'}>{e.status}</Badge> : '—'}</TableCell><TableCell className="text-sm whitespace-normal">{e.error}</TableCell></TableRow>)}</TableBody>
                </Table></div>
              )}
            </div>
          </>
        )}
      </CardContent>
    </Card>
  );
}

export function PlatformsView({ api }: { api: Record<string, ApiStat> }) {
  const { connections: CONNECTIONS, runs, agents } = useData();
  const router = useRouter();
  const [sel, setSel] = useState(CONNECTIONS[0]?.id ?? '');
  const selected = CONNECTIONS.find((c) => c.id === sel) ?? CONNECTIONS[0];
  const [deleting, setDeleting] = useState<Connection | null>(null);
  const [busy, setBusy] = useState(false);
  return (
    <>
      <PageHeader title="Platforms" description="Where your voice agents live. Vapi and Bolna are primary. Every connection starts sessions by REST, with no telephony." actions={<AddDialog />} />
      <div className="grid gap-8 p-4 md:p-8">
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {CONNECTIONS.map((c) => {
            const p = platform(c.platform);
            return (
              <Card key={c.id} className={cn('cursor-pointer transition-colors hover:bg-muted/40', sel === c.id && 'ring-2 ring-foreground')} onClick={() => setSel(c.id)}>
                <CardHeader>
                  <div className="flex items-center justify-between gap-2"><Badge variant="secondary">{p.label}</Badge><ConnStatus status={c.status} /></div>
                  <CardTitle>{c.name}</CardTitle>
                  <CardDescription>{c.agents} agents · tested {c.tested}</CardDescription>
                </CardHeader>
                <CardContent className="grid gap-2 text-sm">
                  {c.error && <p className="text-destructive">{c.error}</p>}
                  {(() => { const st = connectionStats(c, runs, agents, api[c.id]); return (
                    <div className="grid grid-cols-3 gap-2 rounded-md bg-muted/50 p-2 text-center">
                      <div><div className="text-xs text-muted-foreground">API calls 24 h</div><div className="font-semibold tabular-nums">{st.api?.calls ?? 0}</div></div>
                      <div><div className="text-xs text-muted-foreground">Errors</div><div className={cn('font-semibold tabular-nums', (st.errorRate ?? 0) > 5 && 'text-destructive')}>{st.errorRate === null ? '—' : `${st.errorRate}%`}</div></div>
                      <div><div className="text-xs text-muted-foreground">Open now</div><div className="font-semibold tabular-nums">{st.sessionsNow}</div></div>
                    </div>); })()}
                  <p className="text-muted-foreground">{p.session}</p>
                </CardContent>
                <CardFooter className="gap-2">
                  <Button size="sm" variant="outline" onClick={async (e) => { e.stopPropagation(); const r = await testConnection(c.id); if (r.ok) toast(String(r.data)); else toast.error(r.error); router.refresh(); }}><RefreshCw /> Test</Button>
                  <Button size="sm" variant="ghost" className="ml-auto text-destructive hover:bg-destructive/10 hover:text-destructive" onClick={(e) => { e.stopPropagation(); setDeleting(c); }}><Trash2 /> Delete</Button>
                </CardFooter>
              </Card>
            );
          })}
        </div>
        <Dialog open={!!deleting} onOpenChange={(o) => { if (!o && !busy) setDeleting(null); }}>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Delete {deleting?.name}?</DialogTitle>
              <DialogDescription>Its stored keys are removed. {deleting?.agents ? `${deleting.agents} agent${deleting.agents === 1 ? '' : 's'} on it stay, but lose their connection until you connect them again.` : 'No agents use it.'} Past runs and reports are kept.</DialogDescription>
            </DialogHeader>
            <DialogFooter>
              <Button variant="outline" disabled={busy} onClick={() => setDeleting(null)}>Cancel</Button>
              <Button variant="destructive" disabled={busy} onClick={async () => {
                if (!deleting) return;
                setBusy(true);
                const r = await deleteConnection(deleting.id);
                setBusy(false);
                if (!r.ok) { toast.error(r.error); return; }
                toast.success(`${deleting.name} deleted`);
                if (sel === deleting.id) setSel('');
                setDeleting(null);
                router.refresh();
              }}><Trash2 /> {busy ? 'Deleting…' : 'Delete connection'}</Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
        {selected ? <Detail conn={selected} api={api[selected.id]} /> : <Card className="py-10"><CardContent className="text-center text-muted-foreground">No platform connections yet. Add Vapi or Bolna to begin.</CardContent></Card>}
        <section className="grid gap-3">
          <h2 className="text-lg font-semibold">Supported platforms</h2>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {PLATFORMS.map((p) => (
              <div key={p.id} className="grid gap-1 rounded-lg border p-3">
                <div className="flex items-center justify-between gap-2"><span className="font-medium">{p.label}</span><Badge variant={p.status === 'available' ? 'default' : 'secondary'}>{STATUS_LABEL[p.status]}</Badge></div>
                <span className="text-xs text-muted-foreground">{p.unavailable ?? `${p.tester ? 'Tester + target' : 'Target'} · ${p.session}`}</span>
                <span className="text-xs text-muted-foreground">{p.statusNote}</span>
              </div>
            ))}
          </div>
        </section>
      </div>
    </>
  );
}
