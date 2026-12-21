'use client';

import { useState } from 'react';
import Link from 'next/link';
import { toast } from 'sonner';
import { Layers } from 'lucide-react';
import { PageHeader } from '@/components/vats/page-header';
import { ScoreNumber } from '@/components/vats/bits';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Checkbox } from '@/components/ui/checkbox';
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Progress } from '@/components/ui/progress';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Slider } from '@/components/ui/slider';
import { useData } from '@/components/vats/data-context';
import { SchedulesPanel, type Schedule } from '@/components/vats/schedules-panel';
import { createBatch } from '@/lib/server/actions';
import { useRouter } from 'next/navigation';

function NewBatch() {
  const { agents: AGENTS, suites: SUITES, sheets: SHEETS } = useData();
  const router = useRouter();
  const [targets, setTargets] = useState<string[]>([]);
  const [name, setName] = useState(''), [tester, setTester] = useState(AGENTS.find((a) => a.role === 'tester')?.id ?? ''), [suiteId, setSuiteId] = useState(SUITES[0]?.id ?? ''), [sheetId, setSheetId] = useState(SHEETS[0]?.id ?? ''), [open, setOpen] = useState(false), [busy, setBusy] = useState(false);
  const [repeat, setRepeat] = useState([1]);
  const [par, setPar] = useState([3]);
  const total = targets.length * repeat[0];
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild><Button><Layers /> New batch</Button></DialogTrigger>
      <DialogContent className="sm:max-w-2xl">
        <DialogHeader><DialogTitle>New batch</DialogTitle><DialogDescription>One tester and suite against several targets at once. Each pair gets its own room.</DialogDescription></DialogHeader>
        <div className="grid gap-4">
          <div className="grid gap-2"><Label htmlFor="bn">Name</Label><Input id="bn" value={name} onChange={(e) => setName(e.target.value)} placeholder="Nightly regression: refunds" /></div>
          <div className="grid gap-3 sm:grid-cols-3">
            <div className="grid gap-2"><Label>Tester</Label><Select value={tester} onValueChange={setTester}><SelectTrigger className="w-full"><SelectValue /></SelectTrigger><SelectContent>{AGENTS.filter((a) => a.role === 'tester').map((a) => <SelectItem key={a.id} value={a.id}>{a.name}</SelectItem>)}</SelectContent></Select></div>
            <div className="grid gap-2"><Label>Suite</Label><Select value={suiteId} onValueChange={setSuiteId}><SelectTrigger className="w-full"><SelectValue /></SelectTrigger><SelectContent>{SUITES.map((s) => <SelectItem key={s.id} value={s.id}>{s.name}</SelectItem>)}</SelectContent></Select></div>
            <div className="grid gap-2"><Label>Sheet</Label><Select value={sheetId} onValueChange={setSheetId}><SelectTrigger className="w-full"><SelectValue /></SelectTrigger><SelectContent>{SHEETS.map((s) => <SelectItem key={s.id} value={s.id}>{s.name}</SelectItem>)}</SelectContent></Select></div>
          </div>
          <div className="grid gap-2"><Label>Targets</Label>
            <div className="grid gap-1 rounded-md border p-2">
              {AGENTS.filter((a) => a.role === 'target').map((a) => (
                <label key={a.id} className="flex items-center gap-3 rounded p-2 hover:bg-muted"><Checkbox disabled={!a.reachable} checked={targets.includes(a.id)} onCheckedChange={(v) => setTargets((t) => (v ? [...t, a.id] : t.filter((x) => x !== a.id)))} /><span className="flex-1 text-sm">{a.name}</span>{!a.reachable && <span className="text-xs text-muted-foreground">not fetched</span>}</label>
              ))}
            </div>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="grid gap-2"><div className="flex justify-between"><Label>Repeat each pair</Label><span className="text-sm text-muted-foreground">{repeat[0]}×</span></div><Slider min={1} max={5} step={1} value={repeat} onValueChange={setRepeat} /><p className="text-xs text-muted-foreground">Repeats show how stable a score is.</p></div>
            <div className="grid gap-2"><div className="flex justify-between"><Label>Run at once</Label><span className="text-sm text-muted-foreground">{par[0]}</span></div><Slider min={1} max={8} step={1} value={par} onValueChange={setPar} /></div>
          </div>
        </div>
        <DialogFooter className="items-center"><span className="mr-auto text-sm text-muted-foreground">{total} runs · about {total * 9} min of agent time</span><Button disabled={busy || !targets.length || !name.trim() || !tester || !suiteId || !sheetId} onClick={async () => { setBusy(true); const res = await createBatch({ name, tester, suite: suiteId, sheet: sheetId, targets, repeat: repeat[0], concurrency: par[0] }); setBusy(false); if (!res.ok) { toast.error(res.error); return; } toast.success(`Batch created: ${total} runs queued`); setOpen(false); router.push(`/batches/${(res.data as { id: string }).id}`); }}>{busy ? 'Creating…' : 'Start batch'}</Button></DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

type Batch = { id: string; name: string; tester: string; suite: string; sheet: string; status: 'running' | 'done'; created: string; done: number; total: number; targets: string[]; scores: Record<string, number | null> };
export function BatchesView({ batches: BATCHES, schedules }: { batches: Batch[]; schedules: Schedule[] }) {
  const { agent, suite, sheet } = useData();
  const targetName = (id: string) => agent(id).name;
  return (
    <>
      <PageHeader title="Batches" description="Run one suite against many targets, or repeat a pair, in one go. Runs in a batch go at the same time." actions={<NewBatch />} />
      <div className="px-4 pt-4 md:px-8 md:pt-8"><SchedulesPanel schedules={schedules} /></div>
      <div className="grid gap-4 p-4 md:p-8 lg:grid-cols-2 2xl:grid-cols-3">
        {BATCHES.length === 0 && <p className="text-muted-foreground">No batches yet.</p>}
        {BATCHES.map((b) => (
          <Link key={b.id} href={`/batches/${b.id}`} className="rounded-xl focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none">
            <Card className="h-full transition-colors hover:bg-muted/40">
              <CardHeader>
                <div className="flex items-center justify-between gap-2"><CardTitle>{b.name}</CardTitle><Badge variant={b.status === 'running' ? 'default' : 'secondary'}>{b.status}</Badge></div>
                <CardDescription>{agent(b.tester).name} · {suite(b.suite).name} · {sheet(b.sheet).name} · {b.created}</CardDescription>
              </CardHeader>
              <CardContent className="grid gap-3">
                <Progress value={b.total ? (b.done / b.total) * 100 : 0} />
                <div className="grid gap-1.5">
                  {b.targets.map((t) => <div key={t} className="flex items-center justify-between text-sm"><span>{targetName(t)}</span>{b.scores[t] === null ? <span className="text-xs text-muted-foreground">{b.status === 'running' ? 'running…' : 'not scored'}</span> : <ScoreNumber value={b.scores[t] ?? undefined} />}</div>)}
                </div>
              </CardContent>
            </Card>
          </Link>
        ))}
      </div>
    </>
  );
}
