'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { toast } from 'sonner';
import { CalendarClock, Pencil, Play, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Checkbox } from '@/components/ui/checkbox';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Switch } from '@/components/ui/switch';
import { useData } from '@/components/vats/data-context';
import { describeSchedule, type Every } from '@/lib/schedule';
import { deleteSchedule, runScheduleNow, saveSchedule, setScheduleEnabled } from '@/lib/server/actions';
import { cn } from '@/lib/utils';

export type Schedule = { id: string; name: string; tester: string; targets: string[]; suite: string; sheet: string; repeat: number; concurrency: number; every: Every; atMinute: number; days: number[]; enabled: boolean; nextRun: string | null; lastRun: string | null; lastBatch: string | null };
const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const hhmm = (m: number) => `${String(Math.floor(m / 60) % 24).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;

function ScheduleDialog({ s }: { s?: Schedule }) {
  const router = useRouter();
  const { agents, suites, sheets, timeZone } = useData();
  const testers = agents.filter((a) => a.role === 'tester'), targets = agents.filter((a) => a.role === 'target');
  const [open, setOpen] = useState(false), [busy, setBusy] = useState(false);
  const [name, setName] = useState(s?.name ?? ''), [tester, setTester] = useState(s?.tester ?? testers[0]?.id ?? ''), [picked, setPicked] = useState<string[]>(s?.targets ?? []);
  const [suite, setSuite] = useState(s?.suite ?? suites[0]?.id ?? ''), [sheet, setSheet] = useState(s?.sheet ?? sheets[0]?.id ?? '');
  const [every, setEvery] = useState<Every>(s?.every ?? 'daily'), [time, setTime] = useState(hhmm(s?.atMinute ?? 120)), [minute, setMinute] = useState(String((s?.atMinute ?? 0) % 60));
  const [days, setDays] = useState<number[]>(s?.days ?? [1, 2, 3, 4, 5]), [repeat, setRepeat] = useState(String(s?.repeat ?? 1)), [concurrency, setConcurrency] = useState(String(s?.concurrency ?? 2));
  const atMinute = every === 'hourly' ? Number(minute) || 0 : (() => { const [h, m] = time.split(':').map(Number); return (h || 0) * 60 + (m || 0); })();
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>{s ? <Button size="icon-sm" variant="ghost" aria-label={`Edit schedule ${s.name}`}><Pencil /></Button> : <Button variant="outline"><CalendarClock /> New schedule</Button>}</DialogTrigger>
      <DialogContent className="sm:max-w-2xl">
        <DialogHeader><DialogTitle>{s ? 'Edit schedule' : 'New schedule'}</DialogTitle><DialogDescription>Starts a batch on its own at the times you pick. Times are in the workspace time zone ({timeZone}, set in Settings → General). Results, regressions and notifications work as for any batch.</DialogDescription></DialogHeader>
        <div className="grid gap-4">
          <div className="grid gap-2"><Label htmlFor="sn">Name</Label><Input id="sn" value={name} onChange={(e) => setName(e.target.value)} placeholder="Nightly regression: refunds" /></div>
          <div className="grid gap-3 sm:grid-cols-3">
            <div className="grid gap-2"><Label>Tester</Label><Select value={tester} onValueChange={setTester}><SelectTrigger className="w-full"><SelectValue placeholder="Pick one" /></SelectTrigger><SelectContent>{testers.map((a) => <SelectItem key={a.id} value={a.id}>{a.name}</SelectItem>)}</SelectContent></Select></div>
            <div className="grid gap-2"><Label>Suite</Label><Select value={suite} onValueChange={setSuite}><SelectTrigger className="w-full"><SelectValue placeholder="Pick one" /></SelectTrigger><SelectContent>{suites.map((x) => <SelectItem key={x.id} value={x.id}>{x.name}</SelectItem>)}</SelectContent></Select></div>
            <div className="grid gap-2"><Label>Sheet</Label><Select value={sheet} onValueChange={setSheet}><SelectTrigger className="w-full"><SelectValue placeholder="Pick one" /></SelectTrigger><SelectContent>{sheets.map((x) => <SelectItem key={x.id} value={x.id}>{x.name}</SelectItem>)}</SelectContent></Select></div>
          </div>
          <div className="grid gap-2"><Label>Targets</Label>
            <div className="grid gap-1 border p-2">{targets.map((a) => <label key={a.id} className="flex items-center gap-3 p-1.5 text-sm"><Checkbox checked={picked.includes(a.id)} onCheckedChange={(v) => setPicked((p) => (v ? [...p, a.id] : p.filter((x) => x !== a.id)))} /> {a.name}</label>)}</div>
          </div>
          <div className="grid gap-3 sm:grid-cols-3">
            <div className="grid gap-2"><Label>Runs</Label><Select value={every} onValueChange={(v) => setEvery(v as Every)}><SelectTrigger className="w-full"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="hourly">Every hour</SelectItem><SelectItem value="daily">Every day</SelectItem><SelectItem value="weekly">On chosen days</SelectItem></SelectContent></Select></div>
            {every === 'hourly'
              ? <div className="grid gap-2"><Label htmlFor="sm">At minute</Label><Input id="sm" type="number" min={0} max={59} value={minute} onChange={(e) => setMinute(e.target.value)} /></div>
              : <div className="grid gap-2"><Label htmlFor="st">At</Label><Input id="st" type="time" value={time} onChange={(e) => setTime(e.target.value)} /></div>}
            <div className="grid grid-cols-2 gap-2">
              <div className="grid gap-2"><Label htmlFor="sr">Repeat</Label><Input id="sr" type="number" min={1} max={5} value={repeat} onChange={(e) => setRepeat(e.target.value)} /></div>
              <div className="grid gap-2"><Label htmlFor="sc">At once</Label><Input id="sc" type="number" min={1} max={8} value={concurrency} onChange={(e) => setConcurrency(e.target.value)} /></div>
            </div>
          </div>
          {every === 'weekly' && (
            <div className="flex flex-wrap gap-2">{DAYS.map((d, i) => <button key={d} type="button" onClick={() => setDays((x) => (x.includes(i) ? x.filter((y) => y !== i) : [...x, i]))} className={cn('border px-3 py-1.5 text-sm', days.includes(i) ? 'border-foreground bg-foreground text-background' : 'hover:bg-muted')}>{d}</button>)}</div>
          )}
          <p className="text-sm text-muted-foreground">{describeSchedule(every, atMinute, days, timeZone)}. Each time: {picked.length * (Number(repeat) || 1)} run{picked.length * (Number(repeat) || 1) === 1 ? '' : 's'}.</p>
        </div>
        <DialogFooter><Button disabled={busy || !name.trim() || !picked.length} onClick={async () => {
          setBusy(true);
          const r = await saveSchedule({ id: s?.id, name, tester, targets: picked, suite, sheet, repeat: Number(repeat), concurrency: Number(concurrency), every, atMinute, days });
          setBusy(false);
          if (!r.ok) { toast.error(r.error); return; }
          toast.success(s ? 'Schedule saved' : 'Schedule created'); setOpen(false); router.refresh();
        }}>{busy ? 'Saving…' : s ? 'Save' : 'Create schedule'}</Button></DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export function SchedulesPanel({ schedules }: { schedules: Schedule[] }) {
  const router = useRouter();
  const { agent, suite, when, timeZone } = useData();
  const act = async (p: Promise<{ ok: true; data?: unknown } | { ok: false; error: string }>, msg: string) => { const r = await p; if (!r.ok) toast.error(r.error); else { toast.success(msg); router.refresh(); } return r; };
  return (
    <Card>
      <CardHeader className="flex flex-row flex-wrap items-start justify-between gap-3">
        <div className="grid gap-1"><CardTitle>Schedules</CardTitle><CardDescription>Batches that start on their own. Checked every 30 seconds by the worker.</CardDescription></div>
        <ScheduleDialog />
      </CardHeader>
      <CardContent className="grid gap-3">
        {schedules.length === 0 && <p className="text-sm text-muted-foreground">No schedules yet.</p>}
        {schedules.map((s) => (
          <div key={s.id} className={cn('grid gap-2 border p-3 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center', !s.enabled && 'opacity-60')}>
            <div className="grid gap-0.5 text-sm">
              <span className="font-medium">{s.name}</span>
              <span className="text-muted-foreground">{describeSchedule(s.every, s.atMinute, s.days, timeZone)} · {agent(s.tester).name} → {s.targets.map((t) => agent(t).name).join(', ')} · {suite(s.suite).name}</span>
              <span className="text-xs text-muted-foreground">
                {s.enabled && s.nextRun ? `Next: ${when(s.nextRun)}` : 'Paused'}
                {s.lastBatch ? <> · last: <Link href={`/batches/${s.lastBatch}`} className="underline">{s.lastRun ? when(s.lastRun) : 'batch'}</Link></> : ''}
              </span>
            </div>
            <div className="flex items-center gap-1">
              <Switch checked={s.enabled} aria-label={`${s.enabled ? 'Pause' : 'Resume'} ${s.name}`} onCheckedChange={(v) => void act(setScheduleEnabled(s.id, v), v ? 'Resumed' : 'Paused')} />
              <Button size="sm" variant="ghost" onClick={async () => { const r = await act(runScheduleNow(s.id), 'Started as a batch'); if (r.ok && r.data) router.push(`/batches/${r.data}`); }}><Play /> Run now</Button>
              <ScheduleDialog s={s} />
              <Button size="icon-sm" variant="ghost" aria-label={`Delete schedule ${s.name}`} onClick={() => void act(deleteSchedule(s.id), 'Schedule deleted')}><Trash2 /></Button>
            </div>
          </div>
        ))}
      </CardContent>
    </Card>
  );
}
