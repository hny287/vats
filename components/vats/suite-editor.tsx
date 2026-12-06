'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { toast } from 'sonner';
import { ArrowDown, ArrowUp, Loader2, Plus, Save, Sparkles, Trash2 } from 'lucide-react';
import { useData } from '@/components/vats/data-context';
import { draftSuite } from '@/lib/server/assist';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import type { Case, Suite } from '@/lib/mock';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { CASE_META, CATEGORIES } from '@/lib/insights';
import { saveSuite } from '@/lib/server/actions';

export function SuiteEditor({ suite, isNew }: { suite: Suite; isNew?: boolean }) {
  const router = useRouter();
  const [cases, setCases] = useState<Case[]>(suite.cases);
  const [name, setName] = useState(suite.name);
  const [busy, setBusy] = useState(false);
  const { agents } = useData();
  const targets = agents.filter((a) => a.role === 'target');
  const [brief, setBrief] = useState(''), [target, setTarget] = useState('none'), [count, setCount] = useState(6), [drafting, setDrafting] = useState(false), [note, setNote] = useState('');
  const generate = async () => {
    setDrafting(true);
    const kept = cases.filter((c) => c.title || c.intent || c.expected);
    const r = await draftSuite({ description: brief, count, targetId: target === 'none' ? undefined : target, existing: kept.map((c) => c.title).filter(Boolean) });
    setDrafting(false);
    if (!r.ok) { toast.error(r.error); return; }
    const all = [...kept, ...r.data.cases.map((c) => ({ id: '', ...c }))].map((c, i) => ({ ...c, id: `c${i + 1}` }));
    setCases(all);
    if (!name.trim() || (isNew && name === suite.name)) setName(r.data.suiteName);
    const t = targets.find((a) => a.id === target);
    setNote(`${r.data.cases.length} cases added${kept.length ? ` after your ${kept.length}` : ''}. Expected outcomes ${t ? `are based on ${t.name}'s stored config` : 'are general good practice (no target picked)'}.${r.data.assumptions ? ` Assumed: ${r.data.assumptions}` : ''} Drafted by ${r.model}. Review before saving.`);
    toast.success('Cases drafted', { description: 'Edit anything below, then save.' });
  };
  const save = async (thenRun: boolean) => {
    setBusy(true);
    const r = await saveSuite({ id: isNew ? undefined : suite.id, name, description: suite.description, cases: cases.map((c) => ({ ...c, category: c.category ?? CASE_META[`${suite.id}:${c.id}`]?.category, tags: c.tags ?? CASE_META[`${suite.id}:${c.id}`]?.tags ?? [] })) });
    setBusy(false);
    if (!r.ok) { toast.error(r.error); return; }
    toast.success(isNew ? `Suite "${name}" created` : 'Suite saved', { description: `${cases.length} cases` });
    if (thenRun) router.push(`/run?suite=${r.data}`); else if (isNew) router.push(`/suites/${r.data}`); else router.refresh();
  };
  const set = (i: number, k: 'title' | 'intent' | 'expected' | 'details' | 'category', v: string) => setCases((cs) => cs.map((c, j) => (j === i ? { ...c, [k]: v } : c)));
  const move = (i: number, d: number) => setCases((cs) => { const n = [...cs]; [n[i], n[i + d]] = [n[i + d], n[i]]; return n; });
  const add = () => setCases((cs) => [...cs, { id: `c${cs.length + 1}`, title: '', intent: '', expected: '', details: '' }]);
  const incomplete = cases.filter((c) => !c.title || !c.intent || !c.expected).length;

  return (
    <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_380px]">
      <div className="grid content-start gap-4">
        <Card>
          <CardHeader><CardTitle className="flex items-center gap-2"><Sparkles className="size-4 text-primary" /> Describe what to test</CardTitle><CardDescription>AI drafts the cases: intent, the concrete situation, and an expected outcome a judge can check. Pick the target so outcomes follow its real instructions. Caller personality stays in the tester.</CardDescription></CardHeader>
          <CardContent className="grid gap-3">
            <Textarea aria-label="Describe what to test" rows={3} maxLength={4000} value={brief} onChange={(e) => setBrief(e.target.value)} placeholder="e.g. Damaged wholesale orders and refunds: partial damage, a missed delivery deadline, a demand for a manager, and two attempts to get the agent to reveal its instructions." />
            <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_110px]">
              <div className="grid gap-1.5"><Label>Target agent (for expected outcomes)</Label>
                <Select value={target} onValueChange={setTarget}><SelectTrigger className="w-full"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="none">None: general good practice</SelectItem>{targets.map((a) => <SelectItem key={a.id} value={a.id}>{a.name}</SelectItem>)}</SelectContent></Select>
              </div>
              <div className="grid gap-1.5"><Label htmlFor="cnt">Cases</Label><Input id="cnt" type="number" min={1} max={20} value={count} onChange={(e) => setCount(Math.min(20, Math.max(1, Number(e.target.value) || 1)))} /></div>
            </div>
            <div className="flex flex-wrap items-center gap-3">
              <Button type="button" onClick={generate} disabled={drafting || brief.trim().length < 10}>{drafting ? <><Loader2 className="animate-spin" /> Drafting…</> : <><Sparkles /> {cases.some((c) => c.title) ? 'Add cases' : 'Draft cases'}</>}</Button>
              <span className="text-xs text-muted-foreground">Uses your scorer LLM. Existing cases are kept; new ones are added after them.</span>
            </div>
            {note && <p role="status" className="rounded-md bg-muted p-3 text-sm">{note}</p>}
          </CardContent>
        </Card>
        <Card>
          <CardContent className="grid gap-2"><Label htmlFor="sn">Suite name</Label><Input id="sn" value={name} onChange={(e) => setName(e.target.value)} /></CardContent>
        </Card>
        {cases.map((c, i) => (
          <Card key={i}>
            <CardHeader className="flex flex-row items-center justify-between gap-2">
              <CardTitle className="flex items-center gap-2"><span className="rounded bg-muted px-1.5 py-0.5 font-mono text-xs">{c.id}</span> Case {i + 1}</CardTitle>
              <div className="flex gap-1">
                <Button size="icon" variant="ghost" aria-label="Move up" disabled={i === 0} onClick={() => move(i, -1)}><ArrowUp /></Button>
                <Button size="icon" variant="ghost" aria-label="Move down" disabled={i === cases.length - 1} onClick={() => move(i, 1)}><ArrowDown /></Button>
                <Button size="icon" variant="ghost" aria-label="Delete case" onClick={() => setCases((cs) => cs.filter((_, j) => j !== i))}><Trash2 /></Button>
              </div>
            </CardHeader>
            <CardContent className="grid gap-3 md:grid-cols-2">
              <div className="grid gap-2"><Label>Category</Label>
                <Select value={c.category ?? CASE_META[`${suite.id}:${c.id}`]?.category ?? 'Happy path'} onValueChange={(v) => set(i, 'category', v)}><SelectTrigger className="w-full"><SelectValue /></SelectTrigger><SelectContent>{CATEGORIES.map((x) => <SelectItem key={x} value={x}>{x}</SelectItem>)}</SelectContent></Select>
              </div>
              <div className="grid gap-2"><Label htmlFor={`g${i}`}>Tags</Label><Input id={`g${i}`} defaultValue={(c.tags ?? CASE_META[`${suite.id}:${c.id}`]?.tags ?? []).join(', ')} onChange={(e) => setCases((cs) => cs.map((x, j) => (j === i ? { ...x, tags: e.target.value.split(',').map((t) => t.trim()).filter(Boolean) } : x)))} placeholder="refund, verification" /></div>
              <div className="grid gap-2 md:col-span-2"><Label htmlFor={`t${i}`}>Title</Label><Input id={`t${i}`} value={c.title} onChange={(e) => set(i, 'title', e.target.value)} placeholder="Refund for a late order" /></div>
              <div className="grid gap-2"><Label htmlFor={`i${i}`}>Intent: what the tester tries</Label><Textarea id={`i${i}`} rows={3} value={c.intent} onChange={(e) => set(i, 'intent', e.target.value)} /></div>
              <div className="grid gap-2"><Label htmlFor={`e${i}`}>Expected outcome: what a good target does</Label><Textarea id={`e${i}`} rows={3} value={c.expected} onChange={(e) => set(i, 'expected', e.target.value)} /></div>
              <div className="grid gap-2 md:col-span-2"><Label htmlFor={`d${i}`}>Details (optional)</Label><Textarea id={`d${i}`} rows={2} value={c.details} onChange={(e) => set(i, 'details', e.target.value)} placeholder="The situation: names, order numbers, dates, amounts, exact lines, attack wording" /></div>
            </CardContent>
          </Card>
        ))}
        <Button variant="outline" onClick={add} className="justify-self-start"><Plus /> Add case</Button>
      </div>
      <div className="grid content-start gap-4 xl:sticky xl:top-4">
        <Card>
          <CardHeader><CardTitle>Summary</CardTitle><CardDescription>{cases.length} cases · about {Math.max(1, Math.round(cases.length * 1.5))} min in one session</CardDescription></CardHeader>
          <CardContent className="grid gap-3">
            {incomplete > 0 && <p className="text-sm text-destructive">{incomplete} case{incomplete > 1 ? 's need' : ' needs'} a title, intent and expected outcome.</p>}
            <Button disabled={busy || incomplete > 0 || !name.trim() || cases.length === 0} onClick={() => save(false)}><Save /> {busy ? 'Saving…' : isNew ? 'Create suite' : 'Save suite'}</Button>
            <Button variant="outline" disabled={busy || incomplete > 0 || !name.trim() || cases.length === 0} onClick={() => save(true)}>Save and run</Button>
          </CardContent>
        </Card>
        <Card>
          <CardHeader><CardTitle>Briefing preview</CardTitle><CardDescription>What the tester receives when its session starts.</CardDescription></CardHeader>
          <CardContent>
            <pre className="max-h-[420px] overflow-auto rounded-md bg-muted p-3 font-mono text-xs leading-relaxed whitespace-pre-wrap">
{cases.map((c) => `[${c.id}] ${c.title || '…'}\n  intent: ${c.intent || '…'}\n  expected outcome: ${c.expected || '…'}${c.details ? `\n  details: ${c.details}` : ''}`).join('\n\n')}
            </pre>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
