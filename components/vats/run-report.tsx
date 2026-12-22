'use client';

import { RecordingPlayer } from '@/components/vats/recording-player';
import { LiveTimeline } from '@/components/vats/live-timeline';
import { useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { toast } from 'sonner';
import { regenerateSummary } from '@/lib/server/actions';
import { RescoreHistory, type Rescore } from '@/components/vats/rescore';
import { ChevronDown, ChevronUp, RotateCcw, Waypoints } from 'lucide-react';
import { AsciiBg } from '@/components/site/ascii-bg';
import { Bar, ScoreNumber } from '@/components/vats/bits';
import { BarsChart, CriteriaRadar } from '@/components/vats/charts';
import { useData } from '@/components/vats/data-context';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetTrigger } from '@/components/ui/sheet';
import { cn } from '@/lib/utils';
import { METRICS } from '@/lib/mock';
import type { HistRun } from '@/lib/data';

export type RunDetail = {
  hasCall?: boolean;
  metrics: Record<string, unknown>;
  turns: { n: number; side: 'tester' | 'target'; caseKey: string | null; start: number; end: number; latency: number | null; text: string; words: number; flags: string[] }[];
  segments: { key: string; start: number; end: number; boundary: 'marker' | 'inferred' }[];
  cases: { key: string; title: string; intent: string; expected: string }[];
  scores: { caseKey: string | null; criterion: string; value: number | null; level: number | null; maxLevel: number | null; evidence: string[]; reasoning: string; confidence: number | null; scored: boolean }[];
  criteria: { name: string; weight: number; kind: string; scope: string; metric?: string | null; rubric?: { bands?: { below: number | null; level: number }[]; levels?: { level: number; label: string }[] } }[];
  sessions: { side: string; platform: string; transport: string | null; joined: string | null; trackSid: string | null; endReason: string | null; hasRecording: boolean }[];
  judgeCalls: { criterion: string; caseKey: string | null; ms: number; model: string; level?: number; confidence?: number; inputTokens?: number | null; outputTokens?: number | null; error?: string }[];
};

const sec = (ms: number) => `${Math.floor(ms / 60000)}:${String(Math.floor((ms % 60000) / 1000)).padStart(2, '0')}`;
const num = (v: unknown) => (typeof v === 'number' ? v : null);

type Cost = { sides?: { side: string; platform: string; usd: number | null }[]; judge?: { usd: number | null; calls: number }; summary?: number | null; total?: number; complete?: boolean };
const usd = (n: number) => (n >= 0.01 || n === 0 ? `$${n.toFixed(2)}` : `$${n.toFixed(4)}`);
/** Total as charged; marked when a platform gives no price for its side (then left out of the total). */
function costLine(c: unknown, total: number, minutes: number) {
  const k = c as Cost | undefined;
  if (!k?.sides) return `${usd(total)} · ${minutes} min`;
  return `${usd(k.total ?? total)}${k.complete ? '' : ' + unpriced'} · ${minutes} min`;
}
function costParts(c: unknown) {
  const k = c as Cost | undefined;
  if (!k?.sides) return null;
  return [...k.sides.map((s) => `${s.side} ${s.usd === null ? `${s.platform}: no price` : usd(s.usd)}`), `judge ${k.judge?.usd === null ? 'no price' : usd(k.judge?.usd ?? 0)}`, ...(k.summary ? [`summary ${usd(k.summary)}`] : [])].join(' · ');
}

function Stat({ label, value, unit, hint, tone }: { label: string; value: string; unit?: string; hint?: string; tone?: 'bad' | 'good' }) {
  return (
    <div className="grid content-start gap-1 rounded-lg border bg-background/60 p-4">
      <span className="text-xs text-muted-foreground">{label}</span>
      <span className={cn('text-2xl font-medium tabular-nums', tone === 'bad' && 'text-destructive', tone === 'good' && 'text-ok')}>{value}{unit && <span className="ml-1 text-sm font-normal text-muted-foreground">{unit}</span>}</span>
      {hint && <span className="text-xs text-muted-foreground">{hint}</span>}
    </div>
  );
}

type CritDef = { name: string; kind: string; metric?: string | null; rubric?: { bands?: { below: number | null; level: number }[]; levels?: { level: number; label: string }[] } };

/**
 * What a criterion's 0–100 score means, from the scoring sheet's own rubric (frozen with the run), never guessed:
 * judged criteria show their lowest and highest level labels; measured ones show what is measured and the bands.
 */
function scaleHint(c: CritDef) {
  const levels = [...(c.rubric?.levels ?? [])].sort((a, b) => a.level - b.level);
  if (c.kind !== 'measured') return levels.length >= 2 ? `0 = ${levels[0].label} · 100 = ${levels[levels.length - 1].label}` : '0 to 100 by the rubric';
  const m = METRICS.find((x) => x.id === c.metric), unit = m?.unit === 'ms' ? ' ms' : m?.unit === '%' ? '%' : '';
  const bands = [...(c.rubric?.bands ?? [])], top = Math.max(0, ...bands.map((b) => b.level));
  const full = bands.find((b) => b.level === top), zero = bands.find((b) => b.level === 0), prev = bands[bands.indexOf(zero!) - 1];
  const parts = [full?.below !== null && full?.below !== undefined ? `100 under ${full.below}${unit}` : null, zero && prev?.below !== null && prev?.below !== undefined ? `0 at ${prev.below}${unit} or more` : null].filter(Boolean);
  return `${m?.label ?? c.metric ?? 'Measured'}${parts.length ? ` · ${parts.join(', ')}` : ''}`;
}
/** For a criterion that scored 0: why, from the rubric and the measured value. */
function failHint(c: CritDef, evidence?: string[]) {
  const levels = [...(c.rubric?.levels ?? [])].sort((a, b) => a.level - b.level);
  if (c.kind !== 'measured') return `Failed: ${levels[0]?.label ?? 'lowest level'}`;
  const v = evidence?.map((e) => e.match(/=\s*(-?[\d.]+)/)?.[1]).find(Boolean);
  const m = METRICS.find((x) => x.id === c.metric), unit = m?.unit === 'ms' ? ' ms' : '';
  return `Failed: measured ${v ?? '?'}${unit} · ${scaleHint(c)}`;
}

/** A case in the side panel: criteria on the left; the transcript on the right with the judge's evidence highlighted in place. */
function CaseDetail({ caseKey, span, boundary, title, intent, expected, score, scores, turns, names }: {
  caseKey: string; span: string; boundary: string; title: string; intent: string; expected: string; score: number | null;
  scores: RunDetail['scores']; turns: RunDetail['turns']; names: Record<'tester' | 'target', string>;
}) {
  const [pick, setPick] = useState<string | null>(null);
  const norm = (x: string) => x.toLowerCase().replace(/[“”"'’.,!?]/g, '').replace(/\s+/g, ' ').trim();
  // Evidence the judge quoted that appears in a turn; measured criteria quote measurements, which match nothing.
  const quotesIn = (text: string) => scores.filter((x) => !pick || x.criterion === pick).flatMap((x) => x.evidence.map((e) => ({ e: e.replace(/^[“"]|[”"]$/g, '').trim(), c: x.criterion }))).filter((q) => q.e.length > 3 && norm(text).includes(norm(q.e)));
  const highlight = (text: string) => {
    const qs = quotesIn(text);
    if (!qs.length) return text;
    // mark the first quote found (case-insensitive) so the line reads naturally
    const q = qs[0].e; const i = text.toLowerCase().indexOf(q.toLowerCase().replace(/[“”"]/g, ''));
    if (i < 0) return <mark className="rounded bg-warn/30 text-inherit">{text}</mark>;
    return <>{text.slice(0, i)}<mark className="rounded bg-warn/30 px-0.5 text-inherit">{text.slice(i, i + q.length)}</mark>{text.slice(i + q.length)}</>;
  };
  const list = useRef<HTMLUListElement>(null);
  useEffect(() => { if (pick) list.current?.querySelector('[data-hit=true]')?.scrollIntoView({ block: 'center', behavior: 'smooth' }); }, [pick]);
  return (
    <>
      <SheetHeader className="gap-3 border-b px-6 pt-6 pb-5 pr-14">
        <div className="flex items-start gap-4">
          <ScorePill value={score} />
          <div className="grid min-w-0 gap-1">
            <SheetTitle className="text-2xl leading-tight font-semibold">{title}</SheetTitle>
            <span className="font-mono text-xs text-muted-foreground">{caseKey} · {span} · {boundary === 'marker' ? 'marked by the tester' : 'boundary inferred'}</span>
          </div>
        </div>
        {(intent || expected) && (
          <dl className="grid gap-1.5 text-sm">
            {intent && <div className="flex gap-2"><dt className="w-32 shrink-0 text-muted-foreground">Caller wants</dt><dd>{intent}</dd></div>}
            {expected && <div className="flex gap-2"><dt className="w-32 shrink-0 text-muted-foreground">Expected outcome</dt><dd>{expected}</dd></div>}
          </dl>
        )}
      </SheetHeader>
      <div className="grid min-h-0 flex-1 lg:grid-cols-[minmax(0,360px)_minmax(0,1fr)]">
        <aside className="min-h-0 overflow-y-auto border-b p-4 lg:border-r lg:border-b-0">
          <p className="mb-2 px-2 text-xs text-muted-foreground">{scores.length ? 'Pick a criterion to see its evidence in the transcript' : 'No criterion was scored for this case.'}</p>
          <ul className="grid gap-1">
            {scores.map((x) => {
              const measured = x.evidence.filter((e) => !turns.some((tr) => norm(tr.text).includes(norm(e.replace(/^[“"]|[”"]$/g, '')))));
              return (
                <li key={x.criterion}>
                  <button type="button" onClick={() => setPick(pick === x.criterion ? null : x.criterion)} aria-pressed={pick === x.criterion}
                    className={cn('grid w-full gap-1.5 rounded-lg p-3 text-left text-sm transition-colors', pick === x.criterion ? 'bg-muted ring-1 ring-border' : 'hover:bg-muted/50')}>
                    <span className="flex items-center justify-between gap-2"><span className="font-medium">{x.criterion}</span><Pips x={x} /></span>
                    {measured.length > 0 && <span className="font-mono text-xs text-muted-foreground">{measured.join(' · ')}</span>}
                    <span className={cn('text-xs text-muted-foreground', pick !== x.criterion && 'line-clamp-2')}>{x.reasoning}{x.confidence !== null && x.confidence < 1 ? ` Confidence ${x.confidence.toFixed(2)}.` : ''}</span>
                  </button>
                </li>
              );
            })}
          </ul>
        </aside>
        <ul ref={list} className="grid min-h-0 content-start gap-3 overflow-y-auto p-6">
          {turns.length === 0 && <li className="text-sm text-muted-foreground">No speech in this case.</li>}
          {turns.map((x) => {
            const hit = quotesIn(x.text).length > 0;
            return (
              <li key={x.n} data-hit={hit} className={cn('flex flex-col gap-1', x.side === 'target' ? 'items-end' : 'items-start')}>
                <span className="flex items-center gap-2 px-1 text-[11px] text-muted-foreground">
                  <span className={cn('font-semibold', x.side === 'tester' ? 'text-tester' : 'text-target')}>{names[x.side]}</span>
                  <span className="font-mono">{sec(x.start)}</span>
                  {x.latency !== null && <span className={cn('rounded-full px-1.5 font-mono', x.latency > 2000 ? 'bg-destructive/10 text-destructive' : 'bg-muted')}>{x.latency} ms</span>}
                  {x.flags.map((f) => <span key={f} className="rounded-full bg-warn/15 px-1.5 text-warn">{f}</span>)}
                </span>
                <span className={cn('max-w-[80%] rounded-2xl px-4 py-2.5 text-sm leading-relaxed', x.side === 'target' ? 'rounded-tr-md bg-primary/15' : 'rounded-tl-md bg-muted', hit && 'ring-1 ring-warn/50')}>{x.text ? highlight(x.text) : <span className="text-muted-foreground">no transcript</span>}</span>
              </li>
            );
          })}
        </ul>
      </div>
    </>
  );
}

function ScorePill({ value }: { value: number | null }) {
  if (value === null) return <span className="text-muted-foreground">—</span>;
  return <span className={cn('inline-flex min-w-12 shrink-0 justify-center rounded-full px-2.5 py-1 text-base font-semibold tabular-nums', value >= 85 ? 'bg-ok/15 text-ok' : value >= 65 ? 'bg-primary/10 text-primary' : 'bg-destructive/10 text-destructive')}>{value}</span>;
}

/** A rubric level as pips, e.g. 3 of 4. */
function Pips({ x }: { x: { scored: boolean; level: number | null; maxLevel: number | null; value: number | null; reasoning?: string } }) {
  if (!x.scored || !x.maxLevel) return <span className="text-xs text-muted-foreground">{/^Not tested here/.test(x.reasoning ?? "") ? "not tested" : "not scored"}</span>;
  return (
    <span className="flex items-center gap-1" aria-label={`level ${x.level} of ${x.maxLevel}`}>
      {/* Level 0 = failed: empty pips in light red and the count in red, so a zero stands out. */}
      {Array.from({ length: x.maxLevel }, (_, i) => <span key={i} className={cn('h-2 w-4 rounded-full', i < (x.level ?? 0) ? ((x.value ?? 0) < 50 ? 'bg-destructive' : 'bg-primary') : x.level === 0 ? 'bg-destructive/25' : 'bg-muted')} />)}
      <span className={cn('ml-1 w-7 text-right font-mono text-xs', x.level === 0 ? 'font-semibold text-destructive' : 'text-muted-foreground')}>{x.level}/{x.maxLevel}</span>
    </span>
  );
}

/** One player for the call: the stereo mix, or either side's own track. */
/** The platforms' own timing (Vapi today) beside what VATS measured in the room, per side: a cross-check on latency. */
type PT = { platform: string; avg: Record<'transcriber' | 'endpointing' | 'model' | 'voice' | 'total', number | null>; turns: unknown[]; network: { toPlatform: number | null; fromPlatform: number | null } };
function PlatformTimings({ timings, turns, names }: { timings?: Record<string, PT>; turns: RunDetail['turns']; names: Record<'tester' | 'target', string> }) {
  if (!timings || !Object.keys(timings).length) return null;
  const s = (ms: number | null | undefined) => (typeof ms === 'number' ? `${(ms / 1000).toFixed(2)} s` : '—');
  // VATS's measured response time for a side: only turns that answer the other side (a pause mid-answer is not a response).
  const measured = (side: 'tester' | 'target') => {
    const gaps = turns.flatMap((x, i) => (i > 0 && x.side === side && turns[i - 1].side !== side && x.start >= turns[i - 1].end ? [x.start - turns[i - 1].end] : [])).sort((a, b) => a - b);
    return gaps.length ? gaps[Math.floor(gaps.length / 2)] : null;
  };
  const sides = (['target', 'tester'] as const).filter((x) => timings[x]);
  return (
    <div className="grid gap-3">
      <div className="grid gap-0.5"><h3 className="text-sm font-medium">Platform&apos;s own timing</h3><p className="text-xs text-muted-foreground">What each agent&apos;s platform reports for its own turns, beside what VATS measured in the room. The platform starts its clock when it decides the caller has finished; VATS measures the silence a listener hears, so VATS&apos;s number is usually higher.</p></div>
      <div className="grid gap-3 md:grid-cols-2">
        {sides.map((side) => { const p = timings[side]; return (
          <div key={side} className="grid gap-3 border p-4 text-sm">
            <div className="flex flex-wrap items-baseline justify-between gap-2"><span className="font-medium">{names[side]}</span><span className="text-xs text-muted-foreground capitalize">{side} · {p.platform}</span></div>
            <dl className="grid grid-cols-2 gap-x-4 gap-y-2">
              <div><dt className="text-xs text-muted-foreground">{p.platform === 'vapi' ? 'Vapi' : p.platform} says, per turn</dt><dd className="text-lg font-medium tabular-nums">{s(p.avg.total)}</dd></div>
              <div><dt className="text-xs text-muted-foreground">VATS measured, median response</dt><dd className="text-lg font-medium tabular-nums">{s(measured(side))}</dd></div>
            </dl>
            <dl className="grid grid-cols-2 gap-x-4 gap-y-1 text-xs sm:grid-cols-4">
              {([['Hearing', p.avg.transcriber], ['Deciding you finished', p.avg.endpointing], ['Model', p.avg.model], ['Voice', p.avg.voice]] as const).map(([k, v]) => <div key={k}><dt className="text-muted-foreground">{k}</dt><dd className="tabular-nums">{s(v)}</dd></div>)}
            </dl>
            {(p.network.toPlatform !== null || p.network.fromPlatform !== null) && <p className="text-xs text-muted-foreground">Network between {p.platform === 'vapi' ? 'Vapi' : p.platform} and VATS: {s(p.network.toPlatform)} in, {s(p.network.fromPlatform)} out · {p.turns.length} turns</p>}
          </div>
        ); })}
      </div>
    </div>
  );
}

/** How the two sides took turns: pauses inside an answer, cut-ins, restarted sentences (worker/measure.ts turnTaking). */
type TT = { tester: { pauses: number; pauseMedianMs: number | null; cutIns: number; restarts: number }; target: { pauses: number; pauseMedianMs: number | null; cutIns: number; restarts: number }; cutIns: { by: 'tester' | 'target'; over: string; at: number; kind: string; text: string }[]; restarts: { side: 'tester' | 'target'; at: number; text: string }[] };
function TurnTaking({ tt, names }: { tt?: TT; names: Record<'tester' | 'target', string> }) {
  if (!tt) return null;
  const at = (ms: number) => `${Math.floor(ms / 60000)}:${String(Math.floor((ms % 60000) / 1000)).padStart(2, '0')}`;
  const moments = [...tt.cutIns.map((c) => ({ at: c.at, what: `${names[c.by]} cut in ${c.kind === 'over' ? 'over' : 'during a pause'}`, text: c.text })), ...tt.restarts.map((r) => ({ at: r.at, what: `${names[r.side]} restarted`, text: r.text }))].sort((a, b) => a.at - b.at);
  return (
    <div className="grid gap-3">
      <div className="grid gap-0.5"><h3 className="text-sm font-medium">Turn-taking</h3><p className="text-xs text-muted-foreground">Pauses inside an answer (0.8 s or more), cut-ins and restarted sentences. The tester is part of the test: its cut-ins are not the agent&apos;s fault.</p></div>
      <div className="grid gap-3 md:grid-cols-2">
        {(['target', 'tester'] as const).map((side) => (
          <dl key={side} className="grid grid-cols-3 gap-2 border p-4 text-sm">
            <div className="col-span-3 font-medium">{names[side]}</div>
            <div><dt className="text-xs text-muted-foreground">Paused mid-answer</dt><dd className="tabular-nums">{tt[side].pauses}{tt[side].pauseMedianMs ? ` · ${(tt[side].pauseMedianMs! / 1000).toFixed(1)} s` : ''}</dd></div>
            <div><dt className="text-xs text-muted-foreground">Cut in</dt><dd className="tabular-nums">{tt[side].cutIns}</dd></div>
            <div><dt className="text-xs text-muted-foreground">Restarted</dt><dd className="tabular-nums">{tt[side].restarts}</dd></div>
          </dl>
        ))}
      </div>
      {moments.length > 0 && <ul className="grid gap-1 text-xs">{moments.slice(0, 12).map((x, i) => <li key={i} className="grid grid-cols-[44px_minmax(0,1fr)] gap-2"><span className="font-mono text-muted-foreground">{at(x.at)}</span><span><span className="font-medium">{x.what}</span>{x.text && x.text !== '(no transcript)' ? `: “${x.text}”` : ''}</span></li>)}</ul>}
    </div>
  );
}

function CallAudio({ runId, hasCall, sessions, sides, names, segments }: { runId: string; hasCall: boolean; sessions: RunDetail['sessions']; sides: Record<string, Record<string, number | null>>; names: Record<'tester' | 'target', string>; segments: RunDetail['segments'] }) {
  const options = [...(hasCall ? [['call', 'Whole call']] : []), ...(['tester', 'target'] as const).filter((x) => sessions.find((q) => q.side === x)?.hasRecording).map((x) => [x, names[x]])] as [string, string][];
  const [src, setSrc] = useState(options[0]?.[0] ?? 'call');
  if (!options.length) return null;
  const f = sides[src] ?? {};
  const fig = (k: string, u: string) => (f[k] === null || f[k] === undefined ? null : `${f[k]}${u}`);
  const line = src === 'call' ? 'Stereo: tester left, target right' : [fig('speakingSec', ' s speaking'), fig('wpm', ' words/min'), fig('fillers', ' fillers'), fig('snrDb', ' dB SNR')].filter(Boolean).join(' · ');
  return (
    <div className="grid gap-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-1 rounded-lg border bg-muted/40 p-1">
          {options.map(([v, label]) => <button key={v} type="button" aria-pressed={src === v} onClick={() => setSrc(v)} className={cn('h-8 max-w-48 truncate rounded-md px-3 text-sm', src === v ? 'bg-background font-medium shadow-sm ring-1 ring-border' : 'text-muted-foreground hover:text-foreground')}>{label}</button>)}
        </div>
        {line && <span className="text-xs text-muted-foreground">{line}</span>}
      </div>
      <RecordingPlayer key={src} src={`/api/recordings/${runId}/${src}`} label={src === 'call' ? 'the whole call' : `${src} recording`} tone={src === 'tester' ? 'tester' : src === 'target' ? 'target' : 'call'} segments={segments} />
    </div>
  );
}

/** The score as a ring: green from 85, blue from 65, red below. */
function ScoreRing({ value }: { value?: number }) {
  const v = value ?? 0, r = 46, c = 2 * Math.PI * r;
  const tone = value === undefined ? 'text-muted-foreground' : v >= 85 ? 'text-ok' : v >= 65 ? 'text-primary' : 'text-destructive';
  return (
    <div className="relative grid size-28 shrink-0 place-items-center">
      <svg viewBox="0 0 108 108" className="absolute inset-0 -rotate-90" aria-hidden>
        <circle cx="54" cy="54" r={r} fill="none" strokeWidth="9" className="stroke-muted" />
        {value !== undefined && <circle cx="54" cy="54" r={r} fill="none" strokeWidth="9" strokeLinecap="round" strokeDasharray={`${(v / 100) * c} ${c}`} className={cn('stroke-current', tone)} />}
      </svg>
      <span className={cn('text-4xl font-semibold tabular-nums', value === undefined ? 'text-muted-foreground' : 'text-foreground')}>{value ?? '—'}</span>
    </div>
  );
}

type Summary = { overview: string; wentWell: { point: string; cases: string[] }[]; wentWrong: { point: string; cases: string[] }[];
  improvements: { change: string; why: string; cases: string[]; priority: 'high' | 'medium' | 'low' }[]; model: string; at: string; inTok: number; outTok: number };

/** The run in words: an overview, a table of criteria, what went well and wrong, and what to change in the agent. */
function SummaryCard({ runId, summary, crit, runLevel, worst, canRegenerate }: {
  runId: string; summary?: Summary; crit: CritDef[]; runLevel: { criterion: string; value: number | null; scored: boolean; evidence?: string[] }[];
  worst: Record<string, { caseKey: string; value: number } | undefined>; canRegenerate: boolean;
}) {
  const router = useRouter();
  const { when } = useData();
  const [busy, setBusy] = useState(false);
  // Closable; the choice is remembered in this browser for every run.
  const [open, setOpen] = useState(true);
  useEffect(() => { setOpen(localStorage.getItem('vats.summary.open') !== '0'); }, []);
  const toggle = () => setOpen((o) => { localStorage.setItem('vats.summary.open', o ? '0' : '1'); return !o; });
  const regen = async () => { setBusy(true); const r = await regenerateSummary(runId); setBusy(false); if (!r.ok) toast.error(r.error); else { toast.success(`Summary written (${r.data?.inTok} + ${r.data?.outTok} tokens)`); router.refresh(); } };
  const tags = (cs: string[]) => cs.length ? <span className="ml-1 font-mono text-xs text-muted-foreground">{cs.join(', ')}</span> : null;
  const PRI = { high: 'bg-destructive/10 text-destructive', medium: 'bg-warn/15 text-warn', low: 'bg-muted text-muted-foreground' } as const;
  return (
    <Card className="relative isolate gap-0 overflow-hidden py-0">
      {/* The site's hero ASCII glow, in the bottom-right corner, fading out towards the top-left. */}
      {/* Wider than the card and centred near its bottom-right corner, so the card's edge clips it (no hard box edges);
          the top and the left fade out softly. */}
      {/* Only while open: closed, the card is one line tall and the glow would squash into a stripe. */}
      {open && <AsciiBg variant="hero" className="top-[35%] -right-[25%] left-[35%] [mask-composite:intersect] [mask-image:linear-gradient(to_bottom,transparent,black_55%),linear-gradient(to_right,transparent,black_45%)]" />}
      <div className={cn('flex flex-wrap items-start justify-between gap-3 p-6 lg:px-8', open && 'border-b')}>
        <div className="grid gap-1"><h2 className="text-xl font-semibold">Summary</h2>
          {summary && <p className="text-xs text-muted-foreground">Written by {summary.model} from the scores and the judge&apos;s reasoning · {when(summary.at)} · {summary.inTok.toLocaleString('en-US')} + {summary.outTok.toLocaleString('en-US')} tokens</p>}</div>
        <div className="flex gap-2">
          {open && canRegenerate && <Button variant="outline" size="sm" disabled={busy} onClick={regen}><RotateCcw /> {busy ? 'Writing…' : summary ? 'Regenerate' : 'Write summary'}</Button>}
          <Button variant="ghost" size="sm" onClick={toggle} aria-expanded={open} aria-controls="run-summary">{open ? <><ChevronUp /> Hide</> : <><ChevronDown /> Show summary</>}</Button>
        </div>
      </div>
      {open && <div id="run-summary" className="grid gap-6 p-6 lg:px-8">
        {summary ? <p className="max-w-4xl text-base leading-relaxed">{summary.overview}</p> : <p className="text-sm text-muted-foreground">No summary yet. New runs get one automatically when they are scored.</p>}
        <Table>
          <TableHeader><TableRow><TableHead>Criterion</TableHead><TableHead className="text-right">Score</TableHead><TableHead>What it means</TableHead><TableHead>Worst case</TableHead></TableRow></TableHeader>
          <TableBody>{crit.map((c) => {
            const r = runLevel.find((x) => x.criterion === c.name), w = worst[c.name], zero = r?.scored && r.value === 0;
            return (
              <TableRow key={c.name} className={cn(zero && 'bg-destructive/10')}>
                <TableCell className="font-medium">{c.name}</TableCell>
                <TableCell className="text-right"><ScoreNumber value={r?.scored ? r.value ?? undefined : undefined} /></TableCell>
                <TableCell className={cn('text-sm whitespace-normal', zero ? 'font-medium text-destructive' : 'text-muted-foreground')}>{r?.scored ? (zero ? failHint(c, r.evidence) : scaleHint(c)) : 'not scored'}</TableCell>
                <TableCell className="font-mono text-xs">{w ? `${w.caseKey} · ${w.value}` : '—'}</TableCell>
              </TableRow>
            );
          })}</TableBody>
        </Table>
        {summary && <div className="grid gap-6 lg:grid-cols-2">
          <section className="grid content-start gap-2"><h3 className="text-sm font-medium text-ok">What went well</h3>
            {summary.wentWell.length ? <ul className="grid gap-1.5 text-sm">{summary.wentWell.map((x, i) => <li key={i} className="border-l-2 border-ok pl-3">{x.point}{tags(x.cases)}</li>)}</ul> : <p className="text-sm text-muted-foreground">Nothing stood out.</p>}</section>
          <section className="grid content-start gap-2"><h3 className="text-sm font-medium text-destructive">What went wrong</h3>
            {summary.wentWrong.length ? <ul className="grid gap-1.5 text-sm">{summary.wentWrong.map((x, i) => <li key={i} className="border-l-2 border-destructive pl-3">{x.point}{tags(x.cases)}</li>)}</ul> : <p className="text-sm text-muted-foreground">Nothing failed.</p>}</section>
        </div>}
        {summary && summary.improvements.length > 0 && <section className="grid gap-2"><h3 className="text-sm font-medium">Improvements for the agent</h3>
          <Table>
            <TableHeader><TableRow><TableHead>Priority</TableHead><TableHead>Change</TableHead><TableHead>Why</TableHead><TableHead>Cases</TableHead></TableRow></TableHeader>
            <TableBody>{[...summary.improvements].sort((a, b) => ['high', 'medium', 'low'].indexOf(a.priority) - ['high', 'medium', 'low'].indexOf(b.priority)).map((x, i) => (
              <TableRow key={i}><TableCell className="align-top"><span className={cn('rounded-full px-2 py-0.5 text-xs font-medium', PRI[x.priority])}>{x.priority}</span></TableCell>
                <TableCell className="align-top text-sm whitespace-normal">{x.change}</TableCell><TableCell className="align-top text-sm whitespace-normal text-muted-foreground">{x.why}</TableCell>
                <TableCell className="align-top font-mono text-xs">{x.cases.join(', ') || 'call'}</TableCell></TableRow>
            ))}</TableBody>
          </Table></section>}
      </div>}
    </Card>
  );
}

export function RunReport({ run, d, rescores = [], brief }: { run: HistRun; d: RunDetail; rescores?: Rescore[]; brief?: { mode: string; text: string } }) {
  const { runs, agent, suite, sheet } = useData();
  const t = agent(run.tester), g = agent(run.target), s = suite(run.suite), h = sheet(run.sheet);
  const [turnFilter, setTurnFilter] = useState('all');
  const m = d.metrics;
  const runLevel = d.scores.filter((x) => x.caseKey === null);
  const notJudged = runLevel.some((x) => !x.scored && /judge model/i.test(x.reasoning)) || d.scores.some((x) => !x.scored && /No judge model/.test(x.reasoning));
  const prevRun = runs.find((r) => r.target === run.target && r.ts < run.ts && r.score !== undefined);
  const crit = d.criteria.length ? d.criteria : runLevel.map((x) => ({ name: x.criterion, weight: 0, kind: '', scope: '' }));
  const radar = crit.map((c, i) => ({ criterion: c.name.split(' ')[0], now: runLevel.find((x) => x.criterion === c.name)?.value ?? 0, prev: prevRun?.crit[i] ?? null }));
  const lat = d.turns.filter((x) => x.side === 'target' && x.latency !== null).map((x) => ({ turn: `#${x.n}`, latency: x.latency }));
  const hist = useMemo(() => {
    const bins = [500, 1000, 1500, 2000, 3000, 5000];
    const c = bins.map(() => 0);
    for (const l of lat) { const i = bins.findIndex((b) => (l.latency ?? 0) < b); c[i === -1 ? bins.length - 1 : i]++; }
    return bins.map((b, i) => ({ bucket: i === bins.length - 1 ? '3 s+' : `< ${b >= 1000 ? `${b / 1000} s` : `${b} ms`}`, count: c[i] }));
  }, [lat]);
  const sides = (m.sides ?? {}) as Record<string, Record<string, number | null>>;
  const shown = d.turns.filter((x) => turnFilter === 'all' || (turnFilter === 'flagged' ? x.flags.length > 0 : x.side === turnFilter));
  const callEnd = Math.max(1, ...d.turns.map((x) => x.end), ...d.segments.map((x) => x.end));
  const caseScore = (k: string) => (m.perCase as Record<string, number | null> | undefined)?.[k] ?? null;

  return (
    <div className="grid gap-6">
      {run.status === 'stopped' && <Alert><AlertTitle>Stopped early</AlertTitle><AlertDescription>Cases that finished were scored; the rest were not run.</AlertDescription></Alert>}
      {notJudged && <Alert><AlertTitle>Judged criteria were not scored</AlertTitle><AlertDescription>No judge model was configured for this run, so only measured criteria count toward the score. Add one on <Link className="underline" href="/providers">Scorer models</Link>, then run again.</AlertDescription></Alert>}
      {typeof m.endNote === 'string' && <Alert><AlertTitle>Ended before every case was reached</AlertTitle><AlertDescription>{m.endNote} Cases not reached score 0.</AlertDescription></Alert>}
      {typeof m.endReason === 'string' && m.endReason.startsWith('error') && <Alert variant="destructive"><AlertTitle>Ended with an error</AlertTitle><AlertDescription>{m.endReason}</AlertDescription></Alert>}

      <SummaryCard runId={run.id} summary={(m as { summary?: Summary }).summary} crit={crit} runLevel={runLevel} canRegenerate
        worst={Object.fromEntries(crit.map((c) => { const xs = d.scores.filter((x) => x.criterion === c.name && x.caseKey && x.scored && x.value !== null).sort((a, b) => a.value! - b.value!); return [c.name, xs[0] ? { caseKey: xs[0].caseKey!, value: xs[0].value! } : undefined]; }))} />
      {/* first section: verdict, criteria and shape in one summary */}
      <Card className="gap-0 py-0">
        <div className="flex flex-wrap items-center gap-6 p-6 lg:px-8">
          <ScoreRing value={run.score} />
          <div className="grid gap-1.5">
            <div className="flex flex-wrap items-center gap-3">
              <span className="text-xl font-semibold">Overall score <span className="text-base font-normal text-muted-foreground">out of 100</span></span>
              {run.score !== undefined && <span className={cn('rounded-full px-2.5 py-0.5 text-sm font-medium', run.score >= 85 ? 'bg-ok/15 text-ok' : run.score >= 65 ? 'bg-primary/10 text-primary' : 'bg-destructive/10 text-destructive')}>{run.score >= 85 ? 'Strong' : run.score >= 65 ? 'Good' : 'Needs work'}</span>}
            </div>
            <p className="text-sm text-muted-foreground">
              {prevRun?.score !== undefined && run.score !== undefined
                ? <span className={cn('font-medium', run.score >= prevRun.score ? 'text-ok' : 'text-destructive')}>{run.score >= prevRun.score ? '▲ +' : '▼ '}{run.score - prevRun.score} vs <Link className="underline" href={`/runs/${prevRun.id}`}>{prevRun.id.slice(0, 8)}</Link></span>
                : 'First scored run of this target'}
              <span> · {h.name}</span>
            </p>
          </div>
          <div className="ml-auto flex flex-wrap gap-2">
            <Button asChild><Link href={`/run?suite=${run.suite}&sheet=${run.sheet}`}><RotateCcw /> Run again</Link></Button>
            {prevRun && <Button variant="outline" asChild><Link href={`/compare?a=${prevRun.id}&b=${run.id}`}><Waypoints /> Compare</Link></Button>}
          </div>
        </div>
        <div className="grid gap-8 border-t p-6 lg:grid-cols-[minmax(0,1fr)_320px] lg:px-8">
          <div className="grid content-start gap-6">
            <div className="grid gap-4">
              <p className="text-sm font-medium">By criterion <span className="font-normal text-muted-foreground">· 0 to 100, higher is better</span></p>
              {crit.map((c) => {
                const r = runLevel.find((x) => x.criterion === c.name);
                return (
                  // A criterion that scored 0 failed outright: highlighted so it can't be missed (an empty bar is easy to overlook).
                  <div key={c.name} className={cn('grid grid-cols-[minmax(0,1fr)_44px] items-center gap-x-4 gap-y-1.5 sm:grid-cols-[minmax(0,220px)_minmax(0,1fr)_44px]', r?.scored && r.value === 0 && '-mx-3 border-l-4 border-destructive bg-destructive/10 px-3 py-2')}>
                    <span className="min-w-0 text-sm"><span className="block truncate">{c.name}</span><span className={cn('block text-xs', r?.scored && r.value === 0 ? 'font-medium text-destructive' : 'text-muted-foreground')}>{r?.scored && r.value === 0 ? failHint(c, r.evidence) : scaleHint(c)}{c.weight ? ` · weight ${c.weight}` : ''}</span></span>
                    {r?.scored ? (r.value === 0 ? <span aria-hidden className="order-3 col-span-2 h-2.5 rounded-full bg-destructive/25 sm:order-none sm:col-span-1" /> : <Bar value={r.value ?? 0} className="order-3 col-span-2 h-2.5 sm:order-none sm:col-span-1" />) : <span className="order-3 col-span-2 text-xs text-muted-foreground sm:order-none sm:col-span-1">{d.scores.some((x) => x.criterion === c.name && x.caseKey) && d.scores.filter((x) => x.criterion === c.name && x.caseKey).every((x) => /^Not tested here/.test(x.reasoning)) ? 'not tested in any case' : 'not scored'}</span>}
                    <span className="text-right text-base"><ScoreNumber value={r?.scored ? r.value ?? undefined : undefined} /></span>
                  </div>
                );
              })}
            </div>
            <dl className="flex flex-wrap gap-x-8 gap-y-3 border-t pt-5 text-sm">
              {([['Length', run.duration], ['Cases', `${d.segments.length} of ${d.cases.length || s.cases.length}${d.segments.some((x) => x.boundary === 'inferred') ? ' · some inferred' : ''}`], ['Turns', String(d.turns.length)], ['Judge', typeof m.judge === 'string' ? m.judge : 'none'], ['Ended', typeof m.endReason === 'string' ? m.endReason : '—'], ['Cost', costLine(m.cost, run.cost, run.minutes)]] as const).map(([k, v]) => (
                <div key={k} className="min-w-0"><dt className="text-xs text-muted-foreground">{k}</dt><dd className="truncate font-medium">{v}</dd>{k === 'Cost' && costParts(m.cost) && <dd className="text-xs text-muted-foreground">{costParts(m.cost)}</dd>}</div>
              ))}
            </dl>
          </div>
          <div className="grid content-start justify-items-center gap-1 rounded-lg bg-muted/30 p-4">
            <p className="justify-self-start text-sm font-medium">Shape <span className="font-normal text-muted-foreground">{prevRun ? `· against ${prevRun.id.slice(0, 8)}` : '· this run'}</span></p>
            <CriteriaRadar className="w-full max-w-[300px]" data={radar} series={[{ key: 'now', label: 'This run', color: 'var(--chart-1)' }, ...(prevRun ? [{ key: 'prev', label: 'Previous', color: 'var(--chart-3)' }] : [])]} />
          </div>
        </div>
      </Card>

      {/* cases: one card each, details in a side panel */}
      <section className="grid gap-3">
        <div className="flex items-baseline justify-between gap-2"><h2 className="text-xl font-semibold">Cases</h2><span className="text-sm text-muted-foreground">{d.segments.length} of {d.cases.length || s.cases.length} reached</span></div>
        {d.segments.length === 0 ? <Card><CardContent className="py-10 text-center text-sm text-muted-foreground">No case segments for this run.</CardContent></Card> : (
          <div className="grid gap-4 md:grid-cols-2 2xl:grid-cols-3">
            {d.segments.map((c) => {
              const info = d.cases.find((k) => k.key === c.key) ?? s.cases.find((k) => k.id === c.key);
              const ct = d.turns.filter((x) => x.caseKey === c.key);
              const ls = ct.filter((x) => x.side === 'target' && x.latency !== null).map((x) => x.latency!).sort((a, b) => a - b);
              const cs = d.scores.filter((x) => x.caseKey === c.key);
              const v = caseScore(c.key);
              return (
                <Card key={c.key} className="gap-4">
                  <CardHeader className="flex flex-row items-start justify-between gap-3">
                    <div className="grid min-w-0 gap-1">
                      <span className="font-mono text-xs text-muted-foreground">{c.key} · {sec(c.start)}–{sec(c.end)}</span>
                      <CardTitle className="text-lg leading-snug font-semibold">{info?.title ?? c.key}</CardTitle>
                    </div>
                    <ScorePill value={v} />
                  </CardHeader>
                  <CardContent className="grid gap-4">
                    {info && 'intent' in info && info.intent && <p className="line-clamp-2 text-sm text-muted-foreground">{info.intent}</p>}
                    <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
                      <span><span className="font-medium text-foreground tabular-nums">{ct.length}</span> turns</span>
                      <span>p50 <span className="font-medium text-foreground tabular-nums">{ls.length ? `${(ls[Math.floor(ls.length / 2)] / 1000).toFixed(2)} s` : '—'}</span></span>
                      <span><span className="font-medium text-foreground tabular-nums">{ct.filter((x) => x.flags.includes('talk-over')).length}</span> talk-overs</span>
                      {c.boundary === 'inferred' && <span className="text-warn">boundary inferred</span>}
                    </div>
                    {cs.length > 0 && (
                      <ul className="grid gap-1.5">
                        {cs.map((x) => (
                          <li key={x.criterion} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 text-sm">
                            <span className="truncate">{x.criterion}</span>
                            <Pips x={x} />
                          </li>
                        ))}
                      </ul>
                    )}
                    <Sheet>
                      <SheetTrigger asChild><Button variant="outline" size="sm" className="justify-self-start">Open case</Button></SheetTrigger>
                      <SheetContent className="flex flex-col gap-0 overflow-hidden bg-background! p-0 data-[side=right]:w-full data-[side=right]:sm:max-w-[min(1080px,96vw)]">
                        <CaseDetail caseKey={c.key} span={`${sec(c.start)}–${sec(c.end)}`} boundary={c.boundary} title={info?.title ?? c.key} intent={info && 'intent' in info ? info.intent : ''} expected={info && 'expected' in info ? info.expected : ''} score={v} scores={cs} turns={ct} names={{ tester: t.name, target: g.name }} />
                      </SheetContent>
                    </Sheet>
                  </CardContent>
                </Card>
              );
            })}
          </div>
        )}
      </section>

      {/* the whole call: timeline, the call's figures, the recording, each side */}
      <Card>
        <CardHeader><CardTitle>The call</CardTitle><CardDescription>Speech detected on each side&apos;s own track, with the gap before each response and the tester&apos;s case markers.</CardDescription></CardHeader>
        <CardContent className="grid gap-6">
          {d.turns.length
            ? <LiveTimeline names={{ tester: t.name, target: g.name }} segments={d.turns.map((x) => ({ side: x.side, start: x.start, end: x.end }))} marks={d.segments.map((x) => ({ at: x.start, kind: 'case_start', case: x.key }))} elapsed={callEnd} span={callEnd} running={false} />
            : <p className="text-sm text-muted-foreground">No speech recorded.</p>}
          {/* the call's figures, in one quiet row */}
          <dl className="flex flex-wrap gap-x-8 gap-y-3 border-y py-4 text-sm">
            {([
              ['Latency p50', num(m.p50) !== null ? `${m.p50} ms` : '—', false],
              ['p90', num(m.p90) !== null ? `${((m.p90 as number) / 1000).toFixed(2)} s` : '—', (num(m.p90) ?? 0) > 2500],
              ['First word', num(m.timeToFirstWord) !== null ? `${((m.timeToFirstWord as number) / 1000).toFixed(2)} s` : '—', false],
              ['Talk-overs', String(m.talkOvers ?? '—'), (num(m.talkOvers) ?? 0) > 1],
              ['Silences', String(m.silences ?? '—'), (num(m.silences) ?? 0) > 0],
              ['Barge-in yield', num(m.bargeInYield) !== null ? `${m.bargeInYield} ms` : '—', false],
              ['Target talk', num(m.talkRatio) !== null ? `${m.talkRatio}%` : '—', false],
              ['Turns', String(d.turns.length), false],
            ] as const).map(([k, v, bad]) => (
              <div key={k}><dt className="text-xs text-muted-foreground">{k}</dt><dd className={cn('text-lg font-medium tabular-nums', bad && 'text-destructive')}>{v}</dd></div>
            ))}
          </dl>
          <TurnTaking tt={m.turnTaking as TT | undefined} names={{ tester: t.name, target: g.name }} />
          <PlatformTimings timings={m.platformTimings as Record<string, PT> | undefined} turns={d.turns} names={{ tester: t.name, target: g.name }} />
          <CallAudio runId={run.id} hasCall={!!d.hasCall} sessions={d.sessions} sides={sides} names={{ tester: t.name, target: g.name }} segments={d.segments} />
        </CardContent>
      </Card>

      <Tabs defaultValue="turns">
        <TabsList variant="default" className="h-auto max-w-full flex-wrap justify-start gap-1 rounded-lg border bg-muted/40 p-1">
          {([['turns', 'Turns', d.turns.length], ['latency', 'Latency', lat.length], ['judge', 'Judge calls', d.judgeCalls.length], ['inputs', 'Inputs', null], ['meta', 'Meta', rescores.length || null]] as const).map(([v, label, n]) => (
            <TabsTrigger key={v} value={v} className="h-9 flex-none rounded-md px-4 data-active:font-medium data-active:shadow-sm">{label}{n !== null && <span className="ml-1.5 rounded-full bg-muted px-1.5 text-[11px] font-normal tabular-nums text-muted-foreground">{n}</span>}</TabsTrigger>
          ))}
        </TabsList>

        <TabsContent value="turns" className="grid gap-3">
          <div className="flex flex-wrap gap-1 justify-self-start rounded-lg border bg-muted/40 p-1">
            {([['all', 'All', d.turns.length], ['target', 'Target', d.turns.filter((x) => x.side === 'target').length], ['tester', 'Tester', d.turns.filter((x) => x.side === 'tester').length], ['flagged', 'Flagged', d.turns.filter((x) => x.flags.length).length]] as const).map(([v, label, n]) => (
              <button key={v} type="button" aria-pressed={turnFilter === v} onClick={() => setTurnFilter(v)} className={cn('flex h-8 items-center gap-1.5 rounded-md px-3 text-sm', turnFilter === v ? 'bg-background font-medium shadow-sm ring-1 ring-border' : 'text-muted-foreground hover:text-foreground')}>{label}<span className="text-xs text-muted-foreground tabular-nums">{n}</span></button>
            ))}
          </div>
          <Card className="py-0">
            <Table>
              <TableHeader><TableRow><TableHead className="w-10">#</TableHead><TableHead>Case</TableHead><TableHead>Track</TableHead><TableHead className="text-right">Start</TableHead><TableHead className="text-right">Length</TableHead><TableHead className="text-right">Latency</TableHead><TableHead className="text-right">Words</TableHead><TableHead>Said</TableHead><TableHead>Flags</TableHead></TableRow></TableHeader>
              <TableBody>
                {shown.map((x) => (
                  <TableRow key={x.n} className={cn(x.flags.length > 0 && 'bg-warn/5')}>
                    <TableCell className="font-mono text-xs text-muted-foreground">{x.n}</TableCell>
                    <TableCell className="font-mono text-xs">{x.caseKey ?? '—'}</TableCell>
                    <TableCell className={cn('text-xs font-semibold capitalize', x.side === 'tester' ? 'text-tester' : 'text-target')}>{x.side}</TableCell>
                    <TableCell className="text-right font-mono text-xs tabular-nums">{sec(x.start)}</TableCell>
                    <TableCell className="text-right font-mono text-xs tabular-nums">{((x.end - x.start) / 1000).toFixed(1)} s</TableCell>
                    <TableCell className={cn('text-right font-mono text-xs tabular-nums', (x.latency ?? 0) > 2000 && 'text-destructive')}>{x.latency !== null ? `${x.latency} ms` : '—'}</TableCell>
                    <TableCell className="text-right tabular-nums">{x.words}</TableCell>
                    <TableCell className="max-w-md text-sm whitespace-normal">{x.text}</TableCell>
                    <TableCell><div className="flex gap-1">{x.flags.map((f) => <Badge key={f} variant="outline" className="text-warn">{f}</Badge>)}</div></TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </Card>
        </TabsContent>

        <TabsContent value="latency" className="grid gap-6 xl:grid-cols-2">
          <Card><CardHeader><CardTitle>Every target response</CardTitle><CardDescription>Milliseconds from the end of tester speech to the start of target speech, measured on each side&apos;s track.</CardDescription></CardHeader><CardContent>{lat.length ? <BarsChart data={lat} x="turn" series={[{ key: 'latency', label: 'Latency (ms)', color: 'var(--chart-2)' }]} /> : <p className="text-sm text-muted-foreground">No target responses measured.</p>}</CardContent></Card>
          <Card><CardHeader><CardTitle>Distribution</CardTitle></CardHeader><CardContent><BarsChart data={hist} x="bucket" series={[{ key: 'count', label: 'Responses', color: 'var(--chart-1)' }]} /></CardContent></Card>
        </TabsContent>


        <TabsContent value="judge">
          <Card className="py-0">
            <Table>
              <TableHeader><TableRow><TableHead>Criterion</TableHead><TableHead>Case</TableHead><TableHead>Model</TableHead><TableHead className="text-right">Level</TableHead><TableHead className="text-right">Confidence</TableHead><TableHead className="text-right">Tokens in · out</TableHead><TableHead className="text-right">Time</TableHead></TableRow></TableHeader>
              <TableBody>
                {d.judgeCalls.length === 0 && <TableRow><TableCell colSpan={7} className="py-10 text-center text-muted-foreground">No judge calls in this run.</TableCell></TableRow>}
                {d.judgeCalls.map((j, i) => (
                  <TableRow key={i}>
                    <TableCell>{j.criterion}</TableCell><TableCell className="font-mono text-xs">{j.caseKey ?? 'call'}</TableCell><TableCell className="text-xs">{j.model}</TableCell>
                    <TableCell className="text-right tabular-nums">{j.error ? <span className="text-destructive">error</span> : j.level}</TableCell>
                    <TableCell className="text-right tabular-nums">{j.confidence?.toFixed(2) ?? '—'}</TableCell>
                    <TableCell className="text-right tabular-nums">{j.inputTokens ?? '—'} · {j.outputTokens ?? '—'}</TableCell>
                    <TableCell className="text-right tabular-nums">{(j.ms / 1000).toFixed(1)} s</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </Card>
        </TabsContent>

        {/* Kept mounted while hidden: it refreshes the page while a rescore is running, whichever tab is open. */}
        <TabsContent value="meta" forceMount className="grid gap-6 data-[state=inactive]:hidden">
          {brief && (
            <Card>
              <CardHeader><CardTitle>What the tester was told about the target</CardTitle><CardDescription>{brief.mode === 'off' ? 'Nothing: the tester only got its test cases.' : brief.mode === 'full' ? 'Opening line, role and the target\'s full instructions.' : 'Opening line and role.'} Chosen when the run was started, under &ldquo;Tell the tester about the target&rdquo;.</CardDescription></CardHeader>
              {brief.text && <CardContent><pre className="max-h-96 overflow-auto bg-muted p-3 font-mono text-xs whitespace-pre-wrap">{brief.text}</pre></CardContent>}
            </Card>
          )}
          {rescores.length ? <RescoreHistory items={rescores} /> : <p className="text-sm text-muted-foreground">This run has not been rescored. Use Rescore at the top of the page to score it again with a reason.</p>}
        </TabsContent>
        <TabsContent value="inputs">
          <Card>
            <CardHeader><CardTitle>Inputs, frozen at start</CardTitle><CardDescription>Later edits to these don&apos;t change this report.</CardDescription></CardHeader>
            <CardContent className="grid gap-3 text-sm sm:grid-cols-2 lg:grid-cols-4">
              {[['Tester', t.name, `/agents/${t.id}`], ['Target', `${g.name} · ${run.version}`, `/agents/${g.id}`], ['Test suite', `${s.name} (${d.cases.length || s.cases.length} cases)`, `/suites/${s.id}`], ['Scoring sheet', `${h.name} (${d.criteria.length || h.criteria.length} criteria)`, `/sheets/${h.id}`]].map(([k, v, href]) => (
                <div key={k} className="grid gap-1 rounded-md border p-3"><span className="text-xs text-muted-foreground">{k}</span><Link href={href} className="font-medium hover:underline">{v}</Link></div>
              ))}
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  );
}
