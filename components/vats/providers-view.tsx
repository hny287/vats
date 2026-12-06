'use client';

import { useState } from 'react';
import { toast } from 'sonner';
import { Plus } from 'lucide-react';
import { PageHeader } from '@/components/vats/page-header';
import { ConnStatus } from '@/components/vats/bits';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Switch } from '@/components/ui/switch';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { LLM_PROVIDERS, STT_PROVIDERS, type ProviderKind } from '@/lib/mock';
import { useData } from '@/components/vats/data-context';
import { addModel, setModelEnabled, testModel } from '@/lib/server/actions';
import { useRouter } from 'next/navigation';
import { modelStats, type JudgeStat } from '@/lib/insights';
import { createContext, useContext } from 'react';

type Agreement = { decided: number; agree: number | null; by: { criterion: string; decided: number; agree: number }[] };
const Stats = createContext<{ judge: Record<string, JudgeStat>; agreement: Agreement }>({ judge: {}, agreement: { decided: 0, agree: null, by: [] } });
import { BarsChart } from '@/components/vats/charts';
import { Card as C2, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { cn } from '@/lib/utils';

function AddDialog({ kind }: { kind: ProviderKind }) {
  const list = kind === 'llm' ? LLM_PROVIDERS : STT_PROVIDERS;
  const [p, setP] = useState(list[0]);
  const azure = p.startsWith('Azure');
  const [where, setWhere] = useState<'cloud' | 'local'>('cloud');
  const local = where === 'local' || p.includes('local');
  const compatible = p === 'OpenAI-compatible' || local;
  const router = useRouter();
  const [open, setOpen] = useState(false), [busy, setBusy] = useState(false);
  const submit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const g = (k: string) => String(f.get(k) ?? '');
    setBusy(true);
    const res = await addModel({ kind, provider: p, model: g('model'), location: local ? 'local' : 'cloud', priority: Number(g('priority')), credentials: { apiKey: g('apiKey'), baseURL: g('baseURL'), image: g('image') } });
    setBusy(false);
    if (!res.ok) { toast.error(res.error); return; }
    toast.success('Configuration saved', { description: 'The API key is stored encrypted.' }); setOpen(false); router.refresh();
  };
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild><Button><Plus /> Add {kind === 'llm' ? 'LLM' : 'STT'} provider</Button></DialogTrigger>
      <DialogContent>
        <DialogHeader><DialogTitle>Add {kind === 'llm' ? 'an LLM' : 'an STT'} configuration</DialogTitle><DialogDescription>Through the Vercel AI SDK. Keys are encrypted at rest (AES-256-GCM, key derived with Argon2id).</DialogDescription></DialogHeader>
        <form onSubmit={submit} className="grid gap-3">
          <div className="grid gap-2"><Label>Provider</Label>
            <Select value={p} onValueChange={setP}><SelectTrigger className="w-full"><SelectValue /></SelectTrigger><SelectContent>{list.map((x) => <SelectItem key={x} value={x}>{x}</SelectItem>)}</SelectContent></Select>
          </div>
          <div className="grid gap-2"><Label>Where it runs</Label>
            <div className="grid grid-cols-2 gap-2">{(['cloud', 'local'] as const).map((w) => <button key={w} type="button" onClick={() => setWhere(w)} className={`rounded-md border p-2 text-left text-sm ${where === w ? 'border-foreground ring-1 ring-foreground' : ''}`}><span className="font-medium">{w === 'cloud' ? 'Cloud API' : 'Local container'}</span><span className="block text-xs text-muted-foreground">{w === 'cloud' ? 'Provider hosts the model' : 'Runs on this server in Docker'}</span></button>)}</div>
          </div>
          {local && (
            <div className="grid gap-3 rounded-md border border-dashed p-3">
              <div className="grid gap-2"><Label htmlFor="img">Docker image</Label><Input id="img" name="image" defaultValue={kind === 'stt' ? 'ghcr.io/vats/faster-whisper:large-v3' : 'ollama/ollama:latest'} /></div>
              <label className="flex items-center justify-between text-sm">Use GPU<Switch defaultChecked /></label>
              <Button size="sm" variant="outline" className="justify-self-start" onClick={() => toast.success('Container starting', { description: 'Pulling image, then health check on :8001' })}>Start container</Button>
            </div>
          )}
          {(azure || compatible) && <div className="grid gap-2"><Label htmlFor="ep">{azure ? 'Endpoint' : 'Base URL'}</Label><Input id="ep" name="baseURL" placeholder={azure ? 'https://my-resource.openai.azure.com' : local ? 'http://localhost:8001/v1' : 'https://llm.example.com/v1'} /></div>}
          <div className="grid gap-2"><Label htmlFor="k">API key</Label><Input id="k" name="apiKey" type="password" autoComplete="off" /></div>
          <div className="grid gap-2"><Label htmlFor="m">Model</Label><Input id="m" name="model" required placeholder={kind === 'llm' ? 'claude-sonnet-5-5' : 'nova-3'} /></div>
          <div className="grid gap-2"><Label htmlFor="pr">Priority</Label><Input id="pr" name="priority" type="number" defaultValue={0} /></div>
          <DialogFooter><Button type="submit" disabled={busy}>{busy ? 'Saving…' : 'Save'}</Button></DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function ConfigTable({ kind }: { kind: ProviderKind }) {
  const { models } = useData();
  const { judge } = useContext(Stats);
  const router = useRouter();
  const rows = models.filter((m) => m.kind === kind);
  return (
    <Card className="py-0">
      <Table>
        <TableHeader><TableRow><TableHead>Name</TableHead><TableHead>Provider · model</TableHead><TableHead className="text-right">Priority</TableHead><TableHead className="text-right">Calls 7d</TableHead><TableHead className="text-right">{kind === 'llm' ? 'Tokens 7d' : 'Audio 7d'}</TableHead><TableHead className="text-right">Cost 7d</TableHead><TableHead className="text-right">p50 · p95</TableHead><TableHead className="text-right">Errors</TableHead><TableHead>Status</TableHead><TableHead>Enabled</TableHead><TableHead /></TableRow></TableHeader>
        <TableBody>
          {rows.map((m) => { const st = modelStats(m, judge); return (
            <TableRow key={m.id}>
              <TableCell className="font-medium">{m.name}</TableCell>
              <TableCell>{m.provider.replace(/ \(local.*\)/, '')} {m.provider.includes('local') && <Badge variant="outline" className="ml-1">local</Badge>}<div className="font-mono text-xs text-muted-foreground">{m.model}</div></TableCell>
              <TableCell className="text-right tabular-nums">{m.priority}</TableCell>
              <TableCell className="text-right tabular-nums">{st.calls7.toLocaleString('en-US')}</TableCell>
              <TableCell className="text-right tabular-nums">{kind === 'llm' ? `${st.tokens7.toLocaleString('en-US')}k` : '—'}</TableCell>
              <TableCell className="text-right tabular-nums">{st.cost7 === null ? '—' : `$${st.cost7.toFixed(2)}`}</TableCell>
              <TableCell className="text-right font-mono text-xs tabular-nums">{st.p50 ? `${st.p50} · ${st.p95} ms` : '—'}</TableCell>
              <TableCell className={cn('text-right tabular-nums', (st.errorRate ?? 0) > 2 && 'text-destructive')}>{st.calls7 ? `${st.errorRate}%` : '—'}</TableCell>
              <TableCell><ConnStatus status={m.status} label={m.status === 'ok' ? 'Connected' : m.status === 'error' ? 'Failing' : 'Not tested'} /></TableCell>
              <TableCell><Switch checked={m.enabled} aria-label={`Enable ${m.name}`} onCheckedChange={async (v) => { const res = await setModelEnabled(m.id, v); if (!res.ok) toast.error(res.error); router.refresh(); }} /></TableCell>
              <TableCell className="text-right"><TestButton id={m.id} /></TableCell>
            </TableRow>
          ); })}
        </TableBody>
      </Table>
    </Card>
  );
}

function TestButton({ id }: { id: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  return <Button size="sm" variant="outline" disabled={busy} onClick={async () => { setBusy(true); const r = await testModel(id); setBusy(false); if (r.ok) toast.success(r.data ?? 'Test passed'); else toast.error(r.error); router.refresh(); }}>{busy ? 'Testing…' : 'Test'}</Button>;
}

export function ProvidersView({ judge, agreement }: { judge: Record<string, JudgeStat>; agreement: Agreement }) {
  const [tab, setTab] = useState<ProviderKind>('llm');
  const { models } = useData();
  return (
    <Stats.Provider value={{ judge, agreement }}>
      <PageHeader title="Scorer models" description="Our native scorer: an LLM judge for every judged criterion, and STT for sheets that transcribe recordings themselves. Highest enabled priority wins unless a sheet picks one." actions={<AddDialog key={tab} kind={tab} />} />
      <div className="p-4 md:p-8">
        <Tabs value={tab} onValueChange={(v) => setTab(v as ProviderKind)}>
          <TabsList><TabsTrigger value="llm">LLM · judge</TabsTrigger><TabsTrigger value="stt">STT · listening</TabsTrigger></TabsList>
          <TabsContent value="llm" className="mt-4 grid gap-4">
            <ConfigTable kind="llm" />
            <div className="grid gap-6 xl:grid-cols-2">
              <C2><CardHeader><CardTitle>Judge tokens per day (thousands)</CardTitle><CardDescription>Last 14 days, from the judge-call log.</CardDescription></CardHeader><CardContent>
                {(() => { const llms = models.filter((m) => m.kind === 'llm'); const per = llms.map((m) => modelStats(m, judge)); const used = per.filter((p) => p.calls7 > 0);
                  if (!used.length) return <p className="text-sm text-muted-foreground">No judge calls yet. They appear after the first run is scored.</p>;
                  return <BarsChart stacked data={used[0].series.map((d, i) => ({ day: d.day, ...Object.fromEntries(used.map((u, j) => [`m${j}`, u.series[i].tokens])) }))} x="day" series={used.map((u, j) => ({ key: `m${j}`, label: u.m.name, color: `var(--chart-${(j % 5) + 1})` }))} />; })()}
              </CardContent></C2>
              <C2><CardHeader><CardTitle>Judge agreement with people</CardTitle><CardDescription>From your decisions in the Insights review queue: how often you confirmed the judge&apos;s level.</CardDescription></CardHeader>
                <CardContent className="grid gap-4">
                  {agreement.decided === 0 ? <p className="text-sm text-muted-foreground">No reviewed judgments yet. Confirm or override low-confidence judgments on Insights and agreement shows here.</p> : (
                    <>
                      <div className="flex items-end gap-3"><span className="font-heading text-4xl font-light tabular-nums">{agreement.agree}%</span><span className="pb-1 text-sm text-muted-foreground">agreed, over {agreement.decided} reviewed judgment{agreement.decided === 1 ? '' : 's'}</span></div>
                      <div className="grid gap-1.5">{agreement.by.map((c) => <div key={c.criterion} className="grid grid-cols-[minmax(0,1fr)_120px_64px] items-center gap-3 text-xs"><span className="truncate">{c.criterion}</span><div className="h-2 overflow-hidden rounded-full bg-muted"><div className={cn('h-full', c.agree >= 90 ? 'bg-ok' : 'bg-warn')} style={{ width: `${c.agree}%` }} /></div><span className="text-right tabular-nums">{c.agree}% · {c.decided}</span></div>)}</div>
                    </>
                  )}
                </CardContent></C2>
            </div>
            <div className="flex flex-wrap gap-1.5"><span className="mr-1 text-sm text-muted-foreground">Available:</span>{LLM_PROVIDERS.map((p) => <Badge key={p} variant="outline">{p}</Badge>)}</div>
          </TabsContent>
          <TabsContent value="stt" className="mt-4 grid gap-4">
            <ConfigTable kind="stt" />
            <p className="text-sm text-muted-foreground">STT is used only by sheets whose transcript source is “Our STT”. Accuracy is measured once runs use it.</p>
            <div className="flex flex-wrap gap-1.5"><span className="mr-1 text-sm text-muted-foreground">Available:</span>{STT_PROVIDERS.map((p) => <Badge key={p} variant="outline">{p}</Badge>)}</div>
          </TabsContent>
        </Tabs>
      </div>
    </Stats.Provider>
  );
}
