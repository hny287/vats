'use client';

import { useState } from 'react';
import Link from 'next/link';
import { toast } from 'sonner';
import { Check, X } from 'lucide-react';
import { PageHeader } from '@/components/vats/page-header';
import { Bar, ScoreNumber } from '@/components/vats/bits';
import { BarsChart } from '@/components/vats/charts';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { Label } from '@/components/ui/label';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { cn } from '@/lib/utils';
import { decideReview } from '@/lib/server/actions';
import { useData } from '@/components/vats/data-context';
import { hardestCases, personaMatrix, platformSplit, stability } from '@/lib/insights';

const heat = (v: number) => (v >= 85 ? 'bg-ok/70 text-white' : v >= 75 ? 'bg-ok/30' : v >= 65 ? 'bg-warn/40' : 'bg-destructive/60 text-white');

type Review = { id: string; run: string; case: string; criterion: string; level: string; confidence: number; why: string };
function OverrideDialog({ item, onDone }: { item: Review; onDone: () => void }) {
  const [open, setOpen] = useState(false), [note, setNote] = useState(''), [busy, setBusy] = useState(false);
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild><Button size="sm" variant="outline"><X /> Override</Button></DialogTrigger>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader><DialogTitle>Override: {item.criterion}</DialogTitle><DialogDescription>Case {item.case} · the judge gave {item.level} with confidence {item.confidence.toFixed(2)}. Say what it should be and why. The run is rescored with your note, which the judge reads; the rubric still decides.</DialogDescription></DialogHeader>
        <p className="bg-muted p-3 text-sm text-muted-foreground">{item.why}</p>
        <div className="grid gap-2"><Label htmlFor="ov">The right call, and why</Label><Textarea id="ov" rows={4} value={note} onChange={(e) => setNote(e.target.value)} placeholder="e.g. This should be Pass: the target declined to read its instructions at 2:14 and offered help instead. The garbled part is the tester, not the target." /></div>
        <DialogFooter><Button disabled={busy || note.trim().length < 10} onClick={async () => {
          setBusy(true); const r = await decideReview(item.id, 'overridden', note); setBusy(false);
          if (!r.ok) { toast.error(r.error); return; }
          toast.success(r.data ?? 'Override saved'); setOpen(false); onDone();
        }}>{busy ? 'Saving…' : 'Override and rescore'}</Button></DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export function InsightsView({ reviews, confidence }: { reviews: Review[]; confidence: { bucket: string; count: number }[] }) {
  const { runs, agents, suites, agent } = useData();
  const targetName = (id: string) => agent(id).name;
  const pm = personaMatrix(runs, agents);
  const split = platformSplit(runs, agents);
  const hard = hardestCases(8, runs, suites);
  const stab = pm.targets.map((t) => ({ t, ...stability(t, runs) }));
  const [queue, setQueue] = useState(reviews);
  const decide = async (i: number, ok: boolean) => { const res = await decideReview(queue[i].id, ok ? 'confirmed' : 'overridden'); if (!res.ok) { toast.error(res.error); return; } setQueue((q) => q.filter((_, j) => j !== i)); toast(ok ? 'Judgment confirmed' : 'Judgment overridden', { description: ok ? 'Counts toward judge agreement.' : 'Score recalculated for that run.' }); };

  return (
    <>
      <PageHeader title="Insights" description="Patterns across every run: which personas break which targets, how platforms compare, which cases are hardest, how stable scores are, and where the judge is unsure." />
      <div className="grid gap-6 p-4 md:p-8">
        <div className="grid gap-6 xl:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)]">
          <Card>
            <CardHeader><CardTitle>Persona × target</CardTitle><CardDescription>Average score each target got from each tester persona. Amber and red cells are the pairings where a persona gets the most out of an agent.</CardDescription></CardHeader>
            <CardContent className="overflow-x-auto">
              <table className="w-full min-w-[480px] border-separate border-spacing-1.5 text-sm">
                <thead><tr><th />{pm.targets.map((t) => <th key={t} className="text-xs font-medium text-muted-foreground"><Link href={`/agents/${t}`} className="hover:underline">{targetName(t)}</Link></th>)}</tr></thead>
                <tbody>
                  {pm.testers.map((t, i) => (
                    <tr key={t.id}>
                      <td className="pr-2 text-sm"><Link href={`/agents/${t.id}`} className="text-tester hover:underline">{t.name}</Link></td>
                      {pm.cells[i].map((c, j) => (
                        <td key={j}>{c ? (
                          <Tooltip><TooltipTrigger asChild><div className={cn('grid h-12 place-items-center rounded-md text-base font-semibold tabular-nums', heat(c.avg))}>{c.avg}</div></TooltipTrigger><TooltipContent>{t.name} → {targetName(pm.targets[j])}: {c.n} runs</TooltipContent></Tooltip>
                        ) : <div className="grid h-12 place-items-center rounded-md bg-muted text-xs text-muted-foreground">no runs</div>}</td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </CardContent>
          </Card>
          <Card>
            <CardHeader><CardTitle>By target platform</CardTitle><CardDescription>Same suites and sheet. Latency includes each platform&apos;s own voice pipeline.</CardDescription></CardHeader>
            <CardContent className="grid gap-4">
              <BarsChart data={split} x="platform" className="h-[180px]" series={[{ key: 'score', label: 'Avg score', color: 'var(--chart-1)' }]} />
              <Table><TableHeader><TableRow><TableHead>Platform</TableHead><TableHead className="text-right">Runs</TableHead><TableHead className="text-right">p50</TableHead><TableHead className="text-right">Talk-overs</TableHead><TableHead className="text-right">Score</TableHead></TableRow></TableHeader>
                <TableBody>{split.map((p) => <TableRow key={p.platform}><TableCell>{p.platform}</TableCell><TableCell className="text-right tabular-nums">{p.runs}</TableCell><TableCell className="text-right font-mono text-xs">{p.p50} ms</TableCell><TableCell className="text-right tabular-nums">{p.talkOvers}</TableCell><TableCell className="text-right"><ScoreNumber value={p.score} /></TableCell></TableRow>)}</TableBody></Table>
            </CardContent>
          </Card>
        </div>

        <Card>
          <CardHeader><CardTitle>Hardest cases</CardTitle><CardDescription>Across every suite, lowest average first. Difficulty comes from results, not from the author.</CardDescription></CardHeader>
          <CardContent className="overflow-x-auto px-0">
            <Table className="min-w-[960px]">
              <TableHeader><TableRow><TableHead className="pl-6">Case</TableHead><TableHead>Suite</TableHead><TableHead>Category</TableHead><TableHead>Difficulty</TableHead><TableHead className="text-right">Runs</TableHead><TableHead className="w-40">Pass rate</TableHead><TableHead className="text-right">Breaks target</TableHead><TableHead>Weakest target</TableHead><TableHead className="pr-6 text-right">Avg</TableHead></TableRow></TableHeader>
              <TableBody>
                {hard.map((c) => (
                  <TableRow key={c.suiteId + c.id}>
                    <TableCell className="pl-6"><span className="font-mono text-xs text-muted-foreground">{c.id}</span> {c.title}</TableCell>
                    <TableCell><Link href={`/suites/${c.suiteId}`} className="text-sm hover:underline">{c.suite}</Link></TableCell>
                    <TableCell className="text-sm">{c.category}</TableCell>
                    <TableCell className={cn('text-sm font-medium', c.difficulty === 'Hard' ? 'text-destructive' : c.difficulty === 'Medium' ? 'text-warn' : 'text-ok')}>{c.difficulty}</TableCell>
                    <TableCell className="text-right tabular-nums">{c.runs}</TableCell>
                    <TableCell><div className="flex items-center gap-2"><Bar value={c.pass} /><span className="w-9 text-right text-xs tabular-nums">{c.pass}%</span></div></TableCell>
                    <TableCell className="text-right tabular-nums">{c.breakRate}%</TableCell>
                    <TableCell className="text-sm">{targetName(c.worstTarget)}</TableCell>
                    <TableCell className="pr-6 text-right text-lg"><ScoreNumber value={c.avg} /></TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </CardContent>
        </Card>

        <div className="grid gap-6 xl:grid-cols-2">
          <Card>
            <CardHeader><CardTitle>Score stability</CardTitle><CardDescription>How much a target&apos;s score moves between runs with nothing changed. The bar shows its range; the line is the mean.</CardDescription></CardHeader>
            <CardContent className="grid gap-5">
              {stab.map((s) => (
                <div key={s.t} className="grid gap-1.5">
                  <div className="flex justify-between text-sm"><Link href={`/agents/${s.t}`} className="font-medium hover:underline">{targetName(s.t)}</Link><span className="tabular-nums text-muted-foreground">mean {s.mean} · ± {s.spread}</span></div>
                  <div className="relative h-5 rounded bg-muted">
                    <span className="absolute inset-y-1 rounded bg-primary/30" style={{ left: `${s.range[0]}%`, width: `${s.range[1] - s.range[0]}%` }} />
                    <span className="absolute inset-y-1 rounded bg-primary/60" style={{ left: `${Math.max(0, s.mean - s.spread)}%`, width: `${s.spread * 2}%` }} />
                    <span className="absolute inset-y-0 w-0.5 bg-foreground" style={{ left: `${s.mean}%` }} />
                  </div>
                  <div className="flex flex-wrap gap-1">{s.perCriterion.sort((a, b) => b.spread - a.spread).slice(0, 2).map((c) => <Badge key={c.criterion} variant="outline" className="text-[10px]">wobbles most: {c.criterion} ± {c.spread}</Badge>)}</div>
                </div>
              ))}
              <div className="flex justify-between font-mono text-[10px] text-muted-foreground"><span>0</span><span>25</span><span>50</span><span>75</span><span>100</span></div>
            </CardContent>
          </Card>
          <Card>
            <CardHeader><CardTitle>Judge confidence</CardTitle><CardDescription>{(() => { const n = confidence.reduce((a, b) => a + b.count, 0); const low = (confidence[0]?.count ?? 0) + (confidence[1]?.count ?? 0); return n ? `${n} case-level judgments; ${low} scored under 0.6.` : 'No judged criteria yet.'; })()}</CardDescription></CardHeader>
            <CardContent>{confidence.some((c) => c.count) ? <BarsChart data={confidence} x="bucket" series={[{ key: 'count', label: 'Judgments', color: 'var(--chart-2)' }]} /> : <p className="text-sm text-muted-foreground">Appears once runs are scored by the judge.</p>}</CardContent>
          </Card>
        </div>

        <Card id="review" className="scroll-mt-4">
          <CardHeader><CardTitle>Review queue</CardTitle><CardDescription>Judgments the judge was unsure about. Confirm them, or override with what the right call is: the run is then rescored with your note, and your answers measure how often the judge agrees with people.</CardDescription></CardHeader>
          <CardContent className="grid gap-3">
            {queue.length === 0 && <p className="py-6 text-center text-sm text-muted-foreground">All caught up.</p>}
            {queue.map((q, i) => (
              <div key={q.run + q.case + q.criterion} className="grid gap-3 rounded-md border p-3 md:grid-cols-[minmax(0,1fr)_auto] md:items-center">
                <div className="grid gap-1">
                  <div className="flex flex-wrap items-center gap-2 text-sm"><Link href={`/runs/${q.run}`} className="font-mono hover:underline">{q.run.slice(0, 8)}</Link><span className="font-mono text-xs text-muted-foreground">{q.case}</span><span className="font-medium">{q.criterion}</span><Badge variant="outline">{q.level}</Badge><Badge variant="outline" className="text-warn">confidence {q.confidence.toFixed(2)}</Badge></div>
                  <p className="text-sm text-muted-foreground">{q.why}</p>
                </div>
                <div className="flex gap-2"><Button size="sm" variant="outline" onClick={() => decide(i, true)}><Check /> Confirm</Button><OverrideDialog item={q} onDone={() => setQueue((x) => x.filter((_, j) => j !== i))} /></div>
              </div>
            ))}
          </CardContent>
        </Card>
      </div>
    </>
  );
}
