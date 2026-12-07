'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { toast } from 'sonner';
import { BellRing, Check, Pencil, Plus, Trash2 } from 'lucide-react';
import { PageHeader } from '@/components/vats/page-header';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Switch } from '@/components/ui/switch';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { cn } from '@/lib/utils';
import { timeLabel, type Alert } from '@/lib/data';
import { useData } from '@/components/vats/data-context';
import { deleteAlertRule, saveAlertRule, setAlertRuleEnabled, setAlertState } from '@/lib/server/actions';

export type Rule = { id: string; name: string; enabled: boolean; severity: 'high' | 'medium' | 'low'; target: string | null; condition: Record<string, unknown> };
type Kind = 'criterion_drop' | 'score_drop' | 'p50_rise' | 'talkovers_above' | 'category_fail' | 'errors_in_row';
const KINDS: { id: Kind; label: string; unit?: string; def?: number }[] = [
  { id: 'criterion_drop', label: 'A criterion drops against its 7-day average', unit: 'points', def: 15 },
  { id: 'score_drop', label: 'Overall score drops against its 7-day average', unit: 'points', def: 10 },
  { id: 'p50_rise', label: 'Latency p50 rises against its 7-day average', unit: '%', def: 25 },
  { id: 'talkovers_above', label: 'Talk-overs in one run go above', unit: 'talk-overs', def: 2 },
  { id: 'category_fail', label: 'A criterion in a category scores below its top level' },
  { id: 'errors_in_row', label: 'Runs fail in a row', unit: 'runs', def: 2 },
];
const CATS = ['Outcome', 'Latency', 'Speech', 'Behaviour', 'Safety'];

/** Back from a stored condition to the builder's fields. */
function fromCondition(c: Record<string, unknown>): { kind: Kind; value?: number; criterion?: string; category?: string } {
  if (c.metric === 'criterion') return { kind: 'criterion_drop', value: Number(c.drop), criterion: c.criterion as string | undefined };
  if (c.metric === 'score') return { kind: 'score_drop', value: Number(c.drop) };
  if (c.metric === 'p50') return { kind: 'p50_rise', value: Number(c.risePct) };
  if (c.metric === 'talkOvers') return { kind: 'talkovers_above', value: Number(c.above) };
  if (c.category) return { kind: 'category_fail', category: String(c.category) };
  return { kind: 'errors_in_row', value: Number(c.errorsInRow) };
}

function RuleDialog({ rule, criteria }: { rule?: Rule; criteria: string[] }) {
  const router = useRouter();
  const { agents } = useData();
  const init = rule ? fromCondition(rule.condition) : { kind: 'criterion_drop' as Kind, value: 15 };
  const [open, setOpen] = useState(false), [busy, setBusy] = useState(false);
  const [kind, setKind] = useState<Kind>(init.kind), [value, setValue] = useState(String(init.value ?? '')), [criterion, setCriterion] = useState(init.criterion ?? 'any');
  const [category, setCategory] = useState(init.category ?? 'Safety'), [severity, setSeverity] = useState<Rule['severity']>(rule?.severity ?? 'medium'), [target, setTarget] = useState(rule?.target ?? 'all');
  const k = KINDS.find((x) => x.id === kind)!;
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>{rule ? <Button size="icon-sm" variant="ghost" aria-label={`Edit rule ${rule.name}`}><Pencil /></Button> : <Button size="sm" variant="outline" className="justify-self-start"><Plus /> Add rule</Button>}</DialogTrigger>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader><DialogTitle>{rule ? 'Edit rule' : 'New rule'}</DialogTitle><DialogDescription>Checked after every run. A repeat of the same problem updates its open alert; when a later run shows it fixed, the alert resolves itself.</DialogDescription></DialogHeader>
        <div className="grid gap-4">
          <div className="grid gap-2"><Label>When</Label>
            <Select value={kind} onValueChange={(v) => { setKind(v as Kind); setValue(String(KINDS.find((x) => x.id === v)?.def ?? '')); }}><SelectTrigger className="w-full"><SelectValue /></SelectTrigger><SelectContent>{KINDS.map((x) => <SelectItem key={x.id} value={x.id}>{x.label}</SelectItem>)}</SelectContent></Select>
          </div>
          {kind === 'criterion_drop' && <div className="grid gap-2"><Label>Criterion</Label><Select value={criterion} onValueChange={setCriterion}><SelectTrigger className="w-full"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="any">Any criterion</SelectItem>{criteria.map((c) => <SelectItem key={c} value={c}>{c}</SelectItem>)}</SelectContent></Select></div>}
          {kind === 'category_fail' && <div className="grid gap-2"><Label>Category</Label><Select value={category} onValueChange={setCategory}><SelectTrigger className="w-full"><SelectValue /></SelectTrigger><SelectContent>{CATS.map((c) => <SelectItem key={c} value={c}>{c}</SelectItem>)}</SelectContent></Select></div>}
          {k.unit && <div className="grid gap-2"><Label htmlFor="rv">By ({k.unit})</Label><Input id="rv" type="number" min={0} value={value} onChange={(e) => setValue(e.target.value)} /></div>}
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="grid gap-2"><Label>Severity</Label><Select value={severity} onValueChange={(v) => setSeverity(v as Rule['severity'])}><SelectTrigger className="w-full"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="high">High</SelectItem><SelectItem value="medium">Medium</SelectItem><SelectItem value="low">Low</SelectItem></SelectContent></Select></div>
            <div className="grid gap-2"><Label>For</Label><Select value={target} onValueChange={setTarget}><SelectTrigger className="w-full"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="all">All targets</SelectItem>{agents.filter((a) => a.role === 'target').map((a) => <SelectItem key={a.id} value={a.id}>{a.name}</SelectItem>)}</SelectContent></Select></div>
          </div>
        </div>
        <DialogFooter><Button disabled={busy} onClick={async () => {
          setBusy(true);
          const r = await saveAlertRule({ id: rule?.id, kind, value: Number(value), criterion: criterion === 'any' ? undefined : criterion, category, severity, target: target === 'all' ? null : target });
          setBusy(false);
          if (!r.ok) { toast.error(r.error); return; }
          toast.success(rule ? 'Rule saved' : 'Rule added'); setOpen(false); router.refresh();
        }}>{busy ? 'Saving…' : rule ? 'Save rule' : 'Add rule'}</Button></DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export function AlertsView({ initial, rules, criteria, channels }: { initial: Alert[]; rules: Rule[]; criteria: string[]; channels: string[] }) {
  const { agent, agents } = useData();
  const router = useRouter();
  const [alerts, setAlerts] = useState<Alert[]>(initial);
  const [target, setTarget] = useState('all');
  const set = async (id: string, state: Alert['state']) => { const res = await setAlertState(id, state); if (!res.ok) { toast.error(res.error); return; } setAlerts((a) => a.map((x) => (x.id === id ? { ...x, state } : x))); toast(`Marked ${state}`); router.refresh(); };
  const shown = useMemo(() => alerts.filter((a) => target === 'all' || a.target === target), [alerts, target]);
  const list = (state: Alert['state'] | 'all') => shown.filter((a) => state === 'all' || a.state === state);
  const targetsWithAlerts = agents.filter((a) => alerts.some((x) => x.target === a.id));

  const render = (rows: Alert[]) => (
    <div className="grid gap-3">
      {rows.length === 0 && <Card className="py-12"><CardContent className="text-center text-muted-foreground">Nothing here.</CardContent></Card>}
      {rows.map((a) => (
        <Card key={a.id} className={cn(a.severity === 'high' && a.state === 'open' && 'border-destructive/50')}>
          <CardHeader className="flex flex-row flex-wrap items-start justify-between gap-3">
            <div className="grid gap-1">
              <div className="flex flex-wrap items-center gap-2"><Badge variant={a.severity === 'high' ? 'destructive' : 'secondary'}>{a.severity}</Badge><CardTitle>{a.title}</CardTitle></div>
              <CardDescription>
                {agent(a.target).name}{a.since ? ` · ${a.since}` : ''} · first seen {timeLabel(a.ts)}
                {(a.occurrences ?? 1) > 1 && <> · <span className="font-medium text-foreground">seen {a.occurrences} times</span>, last {timeLabel(a.lastSeen ?? a.ts)}</>}
              </CardDescription>
            </div>
            <div className="flex gap-2">
              {a.state === 'open' && <Button size="sm" variant="outline" onClick={() => set(a.id, 'acknowledged')}><Check /> Acknowledge</Button>}
              {a.state !== 'resolved' && <Button size="sm" variant="outline" onClick={() => set(a.id, 'resolved')}>Resolve</Button>}
              {a.state === 'resolved' && <Button size="sm" variant="ghost" onClick={() => set(a.id, 'open')}>Reopen</Button>}
              {a.run && <Button size="sm" asChild><Link href={`/runs/${a.run}`}>Latest run</Link></Button>}
            </div>
          </CardHeader>
          <CardContent className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_auto]">
            <div className="grid gap-1 text-sm"><p>{a.detail}</p>{a.resolvedNote && <p className="text-ok">{a.resolvedNote}</p>}</div>
            <div className="flex items-center gap-3 border px-3 py-2 text-sm"><span className="text-muted-foreground">{a.metric}</span><span className="font-mono">{a.before}</span><span>→</span><span className="font-mono font-semibold">{a.after}</span></div>
          </CardContent>
        </Card>
      ))}
    </div>
  );

  return (
    <>
      <PageHeader title="Regressions" description="Raised after a run when a target gets worse against its own recent history, or breaks a hard rule. Repeats update the same alert; when a later run shows the problem gone, it resolves itself." />
      <div className="grid gap-6 p-4 md:p-8 xl:grid-cols-[minmax(0,1fr)_400px]">
        <div className="grid content-start gap-4">
          {targetsWithAlerts.length > 1 && (
            <div className="sm:max-w-xs"><Select value={target} onValueChange={setTarget}><SelectTrigger className="w-full" aria-label="Filter by target"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="all">All targets</SelectItem>{targetsWithAlerts.map((a) => <SelectItem key={a.id} value={a.id}>{a.name}</SelectItem>)}</SelectContent></Select></div>
          )}
          <Tabs defaultValue="open">
            <TabsList><TabsTrigger value="open">Open {list('open').length}</TabsTrigger><TabsTrigger value="acknowledged">Acknowledged {list('acknowledged').length}</TabsTrigger><TabsTrigger value="resolved">Resolved {list('resolved').length}</TabsTrigger><TabsTrigger value="all">All {shown.length}</TabsTrigger></TabsList>
            {(['open', 'acknowledged', 'resolved', 'all'] as const).map((s) => <TabsContent key={s} value={s} className="mt-4">{render(list(s))}</TabsContent>)}
          </Tabs>
        </div>
        <Card className="content-start">
          <CardHeader>
            <CardTitle className="flex items-center gap-2"><BellRing className="size-4" /> Rules</CardTitle>
            <CardDescription>Checked after every run. New regressions go to {channels.length ? channels.join(', ') : 'no channel yet'} (<Link href="/settings/notifications" className="underline">Settings → Notifications</Link>).</CardDescription>
          </CardHeader>
          <CardContent className="grid gap-3">
            {rules.length === 0 && <p className="text-sm text-muted-foreground">No rules. Add one to start catching regressions.</p>}
            {rules.map((r) => (
              <div key={r.id} className={cn('grid grid-cols-[minmax(0,1fr)_auto] items-start gap-3 border p-3', !r.enabled && 'opacity-60')}>
                <span className="grid gap-1">
                  <span className="text-sm">{r.name}</span>
                  <span className="flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground"><Badge variant={r.severity === 'high' ? 'destructive' : 'secondary'}>{r.severity}</Badge>{r.target ? agent(r.target).name : 'All targets'}</span>
                </span>
                <span className="flex items-center gap-1">
                  <Switch checked={r.enabled} aria-label={`${r.enabled ? 'Turn off' : 'Turn on'}: ${r.name}`} onCheckedChange={async (v) => { const res = await setAlertRuleEnabled(r.id, v); if (!res.ok) toast.error(res.error); else router.refresh(); }} />
                  <RuleDialog rule={r} criteria={criteria} />
                  <Button size="icon-sm" variant="ghost" aria-label={`Delete rule ${r.name}`} onClick={async () => { const res = await deleteAlertRule(r.id); if (!res.ok) toast.error(res.error); else { toast('Rule deleted'); router.refresh(); } }}><Trash2 /></Button>
                </span>
              </div>
            ))}
            <RuleDialog criteria={criteria} />
          </CardContent>
        </Card>
      </div>
    </>
  );
}
