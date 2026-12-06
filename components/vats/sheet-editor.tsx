'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { toast } from 'sonner';
import { Loader2, Plus, Save, Sparkles, Trash2, Undo2 } from 'lucide-react';
import { Textarea } from '@/components/ui/textarea';
import { draftSheet } from '@/lib/server/assist';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';
import { cn } from '@/lib/utils';
import { METRICS, type Criterion, type Sheet } from '@/lib/mock';
import { useData } from '@/components/vats/data-context';
import { saveSheet } from '@/lib/server/actions';

const CATS = ['Outcome', 'Latency', 'Speech', 'Behaviour', 'Safety'];

function MeasuredRubric({ c, onChange }: { c: Criterion; onChange: (c: Criterion) => void }) {
  const bands = c.bands ?? [];
  const unit = METRICS.find((m) => m.id === c.metric)?.unit ?? '';
  return (
    <div className="grid gap-3">
      <div className="grid gap-2 sm:max-w-sm">
        <Label>Metric (measured in our room)</Label>
        <Select value={c.metric} onValueChange={(v) => onChange({ ...c, metric: v })}>
          <SelectTrigger className="w-full"><SelectValue placeholder="Pick a metric" /></SelectTrigger>
          <SelectContent>{METRICS.map((m) => <SelectItem key={m.id} value={m.id}>{m.label}</SelectItem>)}</SelectContent>
        </Select>
      </div>
      <div className="overflow-hidden rounded-md border">
        <div className="grid grid-cols-[70px_minmax(0,1fr)_40px] gap-2 bg-muted px-3 py-2 text-xs font-medium text-muted-foreground"><span>Level</span><span>When the value is below</span><span /></div>
        {bands.map((b, i) => (
          <div key={i} className="grid grid-cols-[70px_minmax(0,1fr)_40px] items-center gap-2 border-t px-3 py-2">
            <Input type="number" value={b.level} aria-label="Level" onChange={(e) => onChange({ ...c, bands: bands.map((x, j) => (j === i ? { ...x, level: +e.target.value } : x)) })} />
            {b.below === null ? <span className="text-sm text-muted-foreground">anything higher</span> : (
              <div className="flex items-center gap-2"><Input type="number" value={b.below} aria-label="Below" onChange={(e) => onChange({ ...c, bands: bands.map((x, j) => (j === i ? { ...x, below: +e.target.value } : x)) })} /><span className="text-sm text-muted-foreground">{unit}</span></div>
            )}
            <Button size="icon" variant="ghost" aria-label="Remove band" disabled={b.below === null} onClick={() => onChange({ ...c, bands: bands.filter((_, j) => j !== i) })}><Trash2 /></Button>
          </div>
        ))}
      </div>
      <Button size="sm" variant="outline" className="justify-self-start" onClick={() => onChange({ ...c, bands: [...bands.slice(0, -1), { level: 0, below: 0 }, ...bands.slice(-1)] })}><Plus /> Add band</Button>
    </div>
  );
}

function JudgedRubric({ c, onChange }: { c: Criterion; onChange: (c: Criterion) => void }) {
  const levels = c.levels ?? [];
  return (
    <div className="grid gap-3">
      <p className="text-xs text-muted-foreground">The judge must pick one level and quote the transcript as evidence.</p>
      {levels.map((l, i) => (
        <div key={i} className="grid gap-2 rounded-md border p-3 sm:grid-cols-[70px_160px_minmax(0,1fr)_40px] sm:items-start">
          <Input type="number" aria-label="Level" value={l.level} onChange={(e) => onChange({ ...c, levels: levels.map((x, j) => (j === i ? { ...x, level: +e.target.value } : x)) })} />
          <Input aria-label="Label" value={l.label} onChange={(e) => onChange({ ...c, levels: levels.map((x, j) => (j === i ? { ...x, label: e.target.value } : x)) })} />
          <Input aria-label="Description" value={l.description ?? ''} placeholder="What this level looks like" onChange={(e) => onChange({ ...c, levels: levels.map((x, j) => (j === i ? { ...x, description: e.target.value } : x)) })} />
          <Button size="icon" variant="ghost" aria-label="Remove level" onClick={() => onChange({ ...c, levels: levels.filter((_, j) => j !== i) })}><Trash2 /></Button>
        </div>
      ))}
      <Button size="sm" variant="outline" className="justify-self-start" onClick={() => onChange({ ...c, levels: [...levels, { level: levels.length, label: '', description: '' }] })}><Plus /> Add level</Button>
    </div>
  );
}

export function SheetEditor({ sheet, isNew }: { sheet: Sheet; isNew?: boolean }) {
  const router = useRouter();
  const [crit, setCrit] = useState<Criterion[]>(sheet.criteria);
  const [transcript, setTranscript] = useState(sheet.transcript);
  const { models } = useData();
  const MODELS = models;
  // Templates and old sheets may name a model that no longer exists: fall back to a real one.
  const real = (kind: 'llm' | 'stt', id?: string) => (models.some((m) => m.id === id && m.kind === kind) ? id! : models.find((m) => m.kind === kind && m.enabled)?.id ?? '');
  const [judge, setJudge] = useState(real('llm', sheet.judge));
  const [stt, setStt] = useState(real('stt', sheet.stt));
  const [name, setName] = useState(sheet.name);
  const [busy, setBusy] = useState(false);
  const targets = useData().agents.filter((a) => a.role === 'target');
  const [brief, setBrief] = useState(''), [target, setTarget] = useState('none'), [drafting, setDrafting] = useState(false), [note, setNote] = useState('');
  const [before, setBefore] = useState<{ crit: Criterion[]; name: string } | null>(null);
  const generate = async () => {
    setDrafting(true);
    const r = await draftSheet({ description: brief, targetId: target === 'none' ? undefined : target });
    setDrafting(false);
    if (!r.ok) { toast.error(r.error); return; }
    setBefore({ crit, name });
    setCrit(r.data.criteria);
    if (!name.trim() || (isNew && name === sheet.name)) setName(r.data.sheetName);
    const t = targets.find((a) => a.id === target);
    const m = r.data.criteria.filter((c) => c.kind === 'measured').length;
    setNote(`${r.data.criteria.length} criteria (${m} measured, ${r.data.criteria.length - m} judged), each with a rubric; weights add up to 100.${t ? ` Outcome criteria follow ${t.name}'s stored config.` : ''} Drafted by ${r.model}. Review before saving.`);
    toast.success('Sheet drafted', { description: 'Your previous criteria can be restored with Undo.' });
  };
  const save = async () => {
    setBusy(true);
    const r = await saveSheet({ id: isNew ? undefined : sheet.id, name, transcript, judge, stt, criteria: crit });
    setBusy(false);
    if (!r.ok) { toast.error(r.error); return; }
    toast.success(isNew ? 'Sheet created' : 'Sheet saved');
    if (isNew) router.push(`/sheets/${r.data}`); else router.refresh();
  };
  const total = crit.reduce((a, c) => a + c.weight, 0);
  const noRubric = crit.filter((c) => (c.kind === 'measured' ? !c.metric || !c.bands?.length : (c.levels?.length ?? 0) < 2));
  const up = (i: number, c: Criterion) => setCrit((cs) => cs.map((x, j) => (j === i ? c : x)));
  const add = () => setCrit((cs) => [...cs, { id: `k${cs.length + 1}`, name: 'New criterion', category: 'Behaviour', scope: 'case', kind: 'judged', weight: 0, levels: [{ level: 0, label: 'Fail', description: '' }, { level: 1, label: 'Pass', description: '' }] }]);

  return (
    <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_340px]">
      <div className="grid content-start gap-4">
        <Card>
          <CardHeader><CardTitle className="flex items-center gap-2"><Sparkles className="size-4 text-primary" /> Describe what to score</CardTitle><CardDescription>AI drafts the criteria with a rubric for each: measured ones (latency, silences, talk-overs) get bands, judged ones get described levels. Weights come out at 100.</CardDescription></CardHeader>
          <CardContent className="grid gap-3">
            <Textarea aria-label="Describe what to score" rows={3} maxLength={4000} value={brief} onChange={(e) => setBrief(e.target.value)} placeholder="e.g. Support line: resolving the case and following refund policy matter most; replies under a second; never talk over the caller; no customer data to unverified callers." />
            <div className="grid gap-1.5 sm:max-w-md"><Label>Target agent (for policy criteria)</Label>
              <Select value={target} onValueChange={setTarget}><SelectTrigger className="w-full"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="none">None: general criteria</SelectItem>{targets.map((a) => <SelectItem key={a.id} value={a.id}>{a.name}</SelectItem>)}</SelectContent></Select>
            </div>
            <div className="flex flex-wrap items-center gap-3">
              <Button type="button" onClick={generate} disabled={drafting || brief.trim().length < 10}>{drafting ? <><Loader2 className="animate-spin" /> Drafting…</> : <><Sparkles /> Draft sheet</>}</Button>
              {before && !drafting && <Button type="button" variant="ghost" onClick={() => { setCrit(before.crit); setName(before.name); setBefore(null); setNote(''); }}><Undo2 /> Undo</Button>}
              <span className="text-xs text-muted-foreground">Replaces the criteria below. Uses your scorer LLM.</span>
            </div>
            {note && <p role="status" className="rounded-md bg-muted p-3 text-sm">{note}</p>}
          </CardContent>
        </Card>
        {crit.map((c, i) => (
          <Card key={c.id}>
            <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-3">
              <Input className="max-w-sm font-medium" value={c.name} aria-label="Criterion name" onChange={(e) => up(i, { ...c, name: e.target.value })} />
              <div className="flex items-center gap-2">
                <Badge variant="outline" className={cn(noRubric.includes(c) && 'border-destructive text-destructive')}>{noRubric.includes(c) ? 'needs rubric' : 'rubric ok'}</Badge>
                <Button size="icon" variant="ghost" aria-label="Delete criterion" onClick={() => setCrit((cs) => cs.filter((_, j) => j !== i))}><Trash2 /></Button>
              </div>
            </CardHeader>
            <CardContent className="grid gap-4">
              <div className="grid gap-3 sm:grid-cols-2 2xl:grid-cols-4">
                <div className="grid gap-2"><Label>Category</Label>
                  <Select value={c.category} onValueChange={(v) => up(i, { ...c, category: v })}><SelectTrigger className="w-full"><SelectValue /></SelectTrigger><SelectContent>{CATS.map((x) => <SelectItem key={x} value={x}>{x}</SelectItem>)}</SelectContent></Select>
                </div>
                <div className="grid gap-2"><Label>Scope</Label>
                  <Select value={c.scope} onValueChange={(v) => up(i, { ...c, scope: v as Criterion['scope'] })}><SelectTrigger className="w-full"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="turn">Per turn</SelectItem><SelectItem value="case">Per case</SelectItem><SelectItem value="call">Whole call</SelectItem></SelectContent></Select>
                </div>
                <div className="grid gap-2"><Label>How it's scored</Label>
                  <ToggleGroup type="single" variant="outline" value={c.kind} onValueChange={(v) => v && up(i, { ...c, kind: v as Criterion['kind'], ...(v === 'measured' && !c.bands ? { metric: 'latency_p50', bands: [{ level: 2, below: 1200 }, { level: 1, below: 2500 }, { level: 0, below: null }] } : {}), ...(v === 'judged' && !c.levels ? { levels: [{ level: 0, label: 'Fail' }, { level: 1, label: 'Pass' }] } : {}) })}>
                    <ToggleGroupItem value="measured">Measured</ToggleGroupItem><ToggleGroupItem value="judged">Judged</ToggleGroupItem>
                  </ToggleGroup>
                </div>
                <div className="grid gap-2"><Label htmlFor={`w${i}`}>Weight %</Label><Input id={`w${i}`} type="number" min={0} max={100} value={c.weight} onChange={(e) => up(i, { ...c, weight: +e.target.value })} /></div>
              </div>
              {c.scope === 'turn' && c.kind === 'judged' && (
                <div className="grid gap-2 sm:max-w-xs"><Label>Roll turns up to the case by</Label>
                  <Select value={c.rollup ?? 'mean'} onValueChange={(v) => up(i, { ...c, rollup: v as 'mean' | 'worst' })}><SelectTrigger className="w-full"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="mean">Average of turns</SelectItem><SelectItem value="worst">Worst turn</SelectItem></SelectContent></Select>
                </div>
              )}
              <div className="grid gap-2"><h3 className="text-sm font-semibold">Rubric</h3>
                {c.kind === 'measured' ? <MeasuredRubric c={c} onChange={(n) => up(i, n)} /> : <JudgedRubric c={c} onChange={(n) => up(i, n)} />}
              </div>
            </CardContent>
          </Card>
        ))}
        <Button variant="outline" className="justify-self-start" onClick={add}><Plus /> Add criterion</Button>
      </div>

      <div className="grid content-start gap-4 xl:sticky xl:top-4">
        <Card>
          <CardHeader><CardTitle>Scorer</CardTitle><CardDescription>Runs as Mastra agents and is traced per run.</CardDescription></CardHeader>
          <CardContent className="grid gap-4">
            <div className="grid gap-2"><Label htmlFor="sheet-name">Sheet name</Label><Input id="sheet-name" value={name} onChange={(e) => setName(e.target.value)} /></div>
            <div className="grid gap-2"><Label>Judge model</Label>
              <Select value={judge} onValueChange={setJudge}><SelectTrigger className="w-full"><SelectValue /></SelectTrigger><SelectContent>{MODELS.filter((m) => m.kind === 'llm' && m.enabled).map((m) => <SelectItem key={m.id} value={m.id}>{m.name}</SelectItem>)}</SelectContent></Select>
            </div>
            <div className="grid gap-2"><Label>Transcript source</Label>
              <RadioGroup value={transcript} onValueChange={(v) => setTranscript(v as Sheet['transcript'])}>
                <label className="flex items-start gap-2 rounded-md border p-3"><RadioGroupItem value="platform" className="mt-0.5" /><span className="grid"><span className="text-sm font-medium">Platform transcript</span><span className="text-xs text-muted-foreground">Fetched from the tester's or target's platform after the run.</span></span></label>
                <label className="flex items-start gap-2 rounded-md border p-3"><RadioGroupItem value="stt" className="mt-0.5" /><span className="grid"><span className="text-sm font-medium">Our STT</span><span className="text-xs text-muted-foreground">We transcribe each side's recording ourselves, which gives exact per-side turns.</span></span></label>
              </RadioGroup>
            </div>
            {transcript === 'stt' && (
              <div className="grid gap-2"><Label>STT provider</Label>
                <Select value={stt} onValueChange={setStt}><SelectTrigger className="w-full"><SelectValue /></SelectTrigger><SelectContent>{MODELS.filter((m) => m.kind === 'stt').map((m) => <SelectItem key={m.id} value={m.id}>{m.name}</SelectItem>)}</SelectContent></Select>
              </div>
            )}
          </CardContent>
        </Card>
        <Card>
          <CardHeader><CardTitle>Weights</CardTitle></CardHeader>
          <CardContent className="grid gap-3">
            <div className="flex h-3 overflow-hidden rounded-full bg-muted">{crit.map((c, i) => <span key={c.id} title={c.name} className={['bg-primary', 'bg-target', 'bg-tester', 'bg-ok', 'bg-warn', 'bg-muted-foreground'][i % 6]} style={{ width: `${Math.min(c.weight, 100)}%` }} />)}</div>
            <p className={cn('text-sm', total === 100 ? 'text-muted-foreground' : 'text-destructive')}>Total {total}%{total !== 100 && ': must add up to 100'}</p>
            {noRubric.length > 0 && <p className="text-sm text-destructive">{noRubric.length} criterion{noRubric.length > 1 ? 'a need' : ' needs'} a complete rubric.</p>}
            <Button disabled={busy || !name.trim() || total !== 100 || noRubric.length > 0} onClick={save}><Save /> {busy ? 'Saving…' : isNew ? 'Create sheet' : 'Save sheet'}</Button>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
