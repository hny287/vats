'use client';

import { Fragment, useMemo, useState } from 'react';
import Link from 'next/link';
import { ChevronDown, Download, RotateCcw, Waypoints } from 'lucide-react';
import { Bar, ScoreNumber } from '@/components/vats/bits';
import { BarsChart, CriteriaRadar } from '@/components/vats/charts';
import { useData } from '@/components/vats/data-context';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';
import { cn } from '@/lib/utils';
import type { HistRun } from '@/lib/data';

export type RunDetail = {
  hasCall?: boolean;
  metrics: Record<string, unknown>;
  turns: { n: number; side: 'tester' | 'target'; caseKey: string | null; start: number; end: number; latency: number | null; text: string; words: number; flags: string[] }[];
  segments: { key: string; start: number; end: number; boundary: 'marker' | 'inferred' }[];
  cases: { key: string; title: string; intent: string; expected: string }[];
  scores: { caseKey: string | null; criterion: string; value: number | null; level: number | null; maxLevel: number | null; evidence: string[]; reasoning: string; confidence: number | null; scored: boolean }[];
  criteria: { name: string; weight: number; kind: string; scope: string }[];
  sessions: { side: string; platform: string; transport: string | null; joined: string | null; trackSid: string | null; endReason: string | null; hasRecording: boolean }[];
  judgeCalls: { criterion: string; caseKey: string | null; ms: number; model: string; level?: number; confidence?: number; inputTokens?: number | null; outputTokens?: number | null; error?: string }[];
};

const sec = (ms: number) => `${Math.floor(ms / 60000)}:${String(Math.floor((ms % 60000) / 1000)).padStart(2, '0')}`;
const num = (v: unknown) => (typeof v === 'number' ? v : null);

function Stat({ label, value, hint, tone }: { label: string; value: string; hint?: string; tone?: 'bad' | 'good' }) {
  return (
    <div className="grid gap-0.5 rounded-md border p-3">
      <span className="text-xs text-muted-foreground">{label}</span>
      <span className={cn('font-heading text-xl font-light tabular-nums', tone === 'bad' && 'text-destructive', tone === 'good' && 'text-ok')}>{value}</span>
      {hint && <span className="text-xs text-muted-foreground">{hint}</span>}
    </div>
  );
}

function CallTimeline({ d }: { d: RunDetail }) {
  const end = Math.max(1, ...d.turns.map((t) => t.end), ...d.segments.map((s) => s.end));
  const X0 = 70, W = 900, x = (ms: number) => X0 + (ms / end) * W;
  const ticks = Array.from({ length: 6 }, (_, i) => (end / 5) * i);
  return (
    <figure className="grid gap-2">
      <div className="overflow-x-auto rounded-md border bg-card p-2">
        <svg viewBox="0 0 990 200" className="block h-auto w-full min-w-[640px]" role="img" aria-label="Speech timeline of the whole call with case boundaries">
          <text x="8" y="76" className="fill-tester text-[12px] font-semibold">Tester</text>
          <text x="8" y="126" className="fill-target text-[12px] font-semibold">Target</text>
          <rect x={X0} y="60" width={W} height="26" rx="3" className="fill-muted" />
          <rect x={X0} y="110" width={W} height="26" rx="3" className="fill-muted" />
          {d.segments.map((s, i) => (
            <g key={s.key}>
              <rect x={x(s.start)} y="40" width={Math.max(1, x(s.end) - x(s.start))} height="106" className={i % 2 ? 'fill-primary/5' : 'fill-primary/10'} />
              <text x={x(s.start) + 4} y="34" className="fill-primary text-[11px]">{s.key}{s.boundary === 'inferred' ? ' (inferred)' : ''}</text>
            </g>
          ))}
          {d.turns.map((t) => <rect key={t.n} x={x(t.start)} y={t.side === 'tester' ? 63 : 113} width={Math.max(1, x(t.end) - x(t.start))} height="20" rx="2" className={cn(t.side === 'tester' ? 'fill-tester' : 'fill-target', t.flags.includes('talk-over') && 'opacity-60')}><title>{`#${t.n} ${t.side} ${sec(t.start)}–${sec(t.end)}${t.latency !== null ? ` · ${t.latency} ms` : ''}: ${t.text}`}</title></rect>)}
          {ticks.map((t) => <text key={t} x={x(t)} y="170" textAnchor="middle" className="fill-muted-foreground font-mono text-[10px]">{sec(t)}</text>)}
        </svg>
      </div>
      <figcaption className="text-xs text-muted-foreground">Bars are speech detected on each side&apos;s own track. Shaded bands are case segments from the tester&apos;s markers. Hover a bar for its text and latency.</figcaption>
    </figure>
  );
}

export function RunReport({ run, d }: { run: HistRun; d: RunDetail }) {
  const { runs, agent, suite, sheet } = useData();
  const t = agent(run.tester), g = agent(run.target), s = suite(run.suite), h = sheet(run.sheet);
  const [open, setOpen] = useState<string | null>(d.segments[0]?.key ?? null);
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
  const caseScore = (k: string) => (m.perCase as Record<string, number | null> | undefined)?.[k] ?? null;

  return (
    <div className="grid gap-6">
      {run.status === 'stopped' && <Alert><AlertTitle>Stopped early</AlertTitle><AlertDescription>Cases that finished were scored; the rest were not run.</AlertDescription></Alert>}
      {notJudged && <Alert><AlertTitle>Judged criteria were not scored</AlertTitle><AlertDescription>No judge model was configured for this run, so only measured criteria count toward the score. Add one on <Link className="underline" href="/providers">Scorer models</Link>, then run again.</AlertDescription></Alert>}
      {typeof m.endReason === 'string' && m.endReason.startsWith('error') && <Alert variant="destructive"><AlertTitle>Ended with an error</AlertTitle><AlertDescription>{m.endReason}</AlertDescription></Alert>}

      <div className="grid gap-6 lg:grid-cols-[300px_minmax(0,1fr)_320px]">
        <Card>
          <CardHeader><CardDescription>Overall score</CardDescription></CardHeader>
          <CardContent className="grid gap-3">
            <div className="flex items-end gap-3"><ScoreNumber value={run.score} className="text-7xl" />{prevRun?.score !== undefined && run.score !== undefined && <span className={cn('mb-3 text-sm font-medium', run.score >= prevRun.score ? 'text-ok' : 'text-destructive')}>{run.score >= prevRun.score ? '+' : ''}{run.score - prevRun.score} vs <Link className="underline" href={`/runs/${prevRun.id}`}>{prevRun.id.slice(0, 8)}</Link></span>}</div>
            <p className="text-sm text-muted-foreground">out of 100 · {h.name}</p>
            <dl className="grid grid-cols-2 gap-y-1 text-sm">
              <dt className="text-muted-foreground">Length</dt><dd className="text-right font-mono">{run.duration}</dd>
              <dt className="text-muted-foreground">Cases</dt><dd className="text-right">{d.segments.length} of {d.cases.length || s.cases.length}</dd>
              <dt className="text-muted-foreground">Turns</dt><dd className="text-right">{d.turns.length}</dd>
              <dt className="text-muted-foreground">Inferred boundaries</dt><dd className="text-right">{d.segments.filter((x) => x.boundary === 'inferred').length}</dd>
              <dt className="text-muted-foreground">Judge</dt><dd className="truncate text-right">{typeof m.judge === 'string' ? m.judge : 'none'}</dd>
              <dt className="text-muted-foreground">Ended</dt><dd className="truncate text-right text-xs">{typeof m.endReason === 'string' ? m.endReason : '—'}</dd>
            </dl>
            <div className="flex flex-wrap gap-2 pt-2">
              <Button variant="outline" size="sm" asChild><Link href={`/run?suite=${run.suite}&sheet=${run.sheet}`}><RotateCcw /> Run again</Link></Button>
              {prevRun && <Button variant="outline" size="sm" asChild><Link href={`/compare?a=${prevRun.id}&b=${run.id}`}><Waypoints /> Compare</Link></Button>}
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardHeader><CardTitle>By criterion</CardTitle><CardDescription>Rubric level reached out of the top level, averaged over cases (worst case for &quot;worst&quot; rollups).</CardDescription></CardHeader>
          <CardContent className="grid gap-4">
            {crit.map((c) => {
              const r = runLevel.find((x) => x.criterion === c.name);
              const why = d.scores.find((x) => x.criterion === c.name && x.reasoning && x.reasoning !== 'Run-level rollup')?.reasoning;
              return (
                <div key={c.name} className="grid grid-cols-[minmax(0,1fr)_48px] items-center gap-x-4 gap-y-1 sm:grid-cols-[170px_minmax(0,1fr)_48px]">
                  <span className="text-sm font-medium">{c.name}</span>
                  {r?.scored ? <Bar value={r.value ?? 0} className="order-3 col-span-2 sm:order-none sm:col-span-1" /> : <span className="order-3 col-span-2 text-xs text-muted-foreground sm:order-none sm:col-span-1">not scored</span>}
                  <span className="text-right"><ScoreNumber value={r?.scored ? r.value ?? undefined : undefined} /></span>
                  <span className="col-span-full text-xs text-muted-foreground sm:col-start-2">{c.weight ? `weight ${c.weight}% · ${c.kind} · ${c.scope}` : ''}{why ? ` · ${why}` : ''}</span>
                </div>
              );
            })}
          </CardContent>
        </Card>
        <Card>
          <CardHeader><CardTitle>Shape</CardTitle><CardDescription>{prevRun ? `Against ${prevRun.id.slice(0, 8)}.` : 'This run.'}</CardDescription></CardHeader>
          <CardContent><CriteriaRadar data={radar} series={[{ key: 'now', label: 'This run', color: 'var(--chart-1)' }, ...(prevRun ? [{ key: 'prev', label: 'Previous', color: 'var(--chart-3)' }] : [])]} /></CardContent>
        </Card>
      </div>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 2xl:grid-cols-8">
        <Stat label="Latency p50" value={num(m.p50) !== null ? `${m.p50} ms` : '—'} />
        <Stat label="Latency p90" value={num(m.p90) !== null ? `${((m.p90 as number) / 1000).toFixed(2)} s` : '—'} tone={(num(m.p90) ?? 0) > 2500 ? 'bad' : undefined} />
        <Stat label="Time to first word" value={num(m.timeToFirstWord) !== null ? `${((m.timeToFirstWord as number) / 1000).toFixed(2)} s` : '—'} hint="target greeting" />
        <Stat label="Talk-overs" value={String(m.talkOvers ?? '—')} tone={(num(m.talkOvers) ?? 0) > 1 ? 'bad' : undefined} />
        <Stat label="Silences" value={String(m.silences ?? '—')} hint={num(m.longestSilence) ? `longest ${((m.longestSilence as number) / 1000).toFixed(1)} s` : undefined} tone={(num(m.silences) ?? 0) > 0 ? 'bad' : 'good'} />
        <Stat label="Barge-in yield" value={num(m.bargeInYield) !== null ? `${m.bargeInYield} ms` : '—'} hint="target stops after interrupt" />
        <Stat label="Target talk ratio" value={num(m.talkRatio) !== null ? `${m.talkRatio}%` : '—'} />
        <Stat label="Cost" value={`$${run.cost.toFixed(2)}`} hint={`${run.minutes} min`} />
      </div>

      <Tabs defaultValue="cases">
        <TabsList className="h-auto max-w-full flex-wrap justify-start">
          <TabsTrigger value="cases">Cases</TabsTrigger><TabsTrigger value="turns">Turns</TabsTrigger><TabsTrigger value="latency">Latency</TabsTrigger>
          <TabsTrigger value="timeline">Timeline</TabsTrigger><TabsTrigger value="audio">Speech and audio</TabsTrigger><TabsTrigger value="judge">Judge calls</TabsTrigger><TabsTrigger value="inputs">Inputs</TabsTrigger>
        </TabsList>

        <TabsContent value="cases">
          <Card className="py-0">
            <Table>
              <TableHeader><TableRow><TableHead>Case</TableHead><TableHead>Span</TableHead><TableHead className="text-right">Turns</TableHead><TableHead className="text-right">Latency p50</TableHead><TableHead>Boundary</TableHead><TableHead className="text-right">Score</TableHead><TableHead className="w-10" /></TableRow></TableHeader>
              <TableBody>
                {d.segments.length === 0 && <TableRow><TableCell colSpan={7} className="py-10 text-center text-muted-foreground">No case segments for this run.</TableCell></TableRow>}
                {d.segments.map((c) => {
                  const info = d.cases.find((k) => k.key === c.key) ?? s.cases.find((k) => k.id === c.key);
                  const ct = d.turns.filter((x) => x.caseKey === c.key);
                  const ls = ct.filter((x) => x.side === 'target' && x.latency !== null).map((x) => x.latency!).sort((a, b) => a - b);
                  const cs = d.scores.filter((x) => x.caseKey === c.key);
                  return (
                    <Fragment key={c.key}>
                      <TableRow className="cursor-pointer" onClick={() => setOpen(open === c.key ? null : c.key)}>
                        <TableCell><span className="font-mono text-xs text-muted-foreground">{c.key}</span> {info?.title}</TableCell>
                        <TableCell className="font-mono text-xs">{sec(c.start)}–{sec(c.end)}</TableCell>
                        <TableCell className="text-right tabular-nums">{ct.length}</TableCell>
                        <TableCell className="text-right font-mono tabular-nums">{ls.length ? `${(ls[Math.floor(ls.length / 2)] / 1000).toFixed(2)} s` : '—'}</TableCell>
                        <TableCell><Badge variant="outline" className={c.boundary === 'marker' ? 'text-ok' : 'text-warn'}>{c.boundary}</Badge></TableCell>
                        <TableCell className="text-right text-lg"><ScoreNumber value={caseScore(c.key) ?? undefined} /></TableCell>
                        <TableCell><ChevronDown className={cn('size-4 transition-transform', open === c.key && 'rotate-180')} /></TableCell>
                      </TableRow>
                      {open === c.key && (
                        <TableRow className="hover:bg-transparent">
                          <TableCell colSpan={7} className="bg-muted/40 p-4 whitespace-normal">
                            <div className="grid gap-4 lg:grid-cols-2">
                              <div className="grid content-start gap-3">
                                <h3 className="font-semibold">Scores and evidence</h3>
                                {cs.map((x) => (
                                  <div key={x.criterion} className="grid gap-1 rounded-md border bg-card p-3 text-sm">
                                    <div className="flex justify-between gap-2"><span className="font-medium">{x.criterion}</span><Badge variant="outline" className={cn(!x.scored && 'text-muted-foreground', x.scored && (x.value ?? 0) < 50 && 'text-destructive')}>{x.scored ? `level ${x.level} of ${x.maxLevel}` : 'not scored'}</Badge></div>
                                    {x.evidence.map((e) => <blockquote key={e} className="border-l-2 pl-3 text-muted-foreground">{e}</blockquote>)}
                                    <p className="text-xs text-muted-foreground">{x.reasoning}{x.confidence !== null && x.confidence < 1 ? ` Confidence ${x.confidence.toFixed(2)}.` : ''}</p>
                                  </div>
                                ))}
                                {info && 'expected' in info && <p className="text-xs text-muted-foreground">Expected outcome: {info.expected}</p>}
                              </div>
                              <div className="grid content-start gap-3">
                                <h3 className="font-semibold">Transcript</h3>
                                <ul className="grid gap-2 text-sm">
                                  {ct.map((x) => (
                                    <li key={x.n} className="grid grid-cols-[44px_64px_minmax(0,1fr)] gap-2">
                                      <span className="font-mono text-xs text-muted-foreground">{sec(x.start)}</span>
                                      <span className={cn('text-xs font-semibold capitalize', x.side === 'tester' ? 'text-tester' : 'text-target')}>{x.side}</span>
                                      <span>{x.text}</span>
                                    </li>
                                  ))}
                                </ul>
                              </div>
                            </div>
                          </TableCell>
                        </TableRow>
                      )}
                    </Fragment>
                  );
                })}
              </TableBody>
            </Table>
          </Card>
        </TabsContent>

        <TabsContent value="turns" className="grid gap-3">
          <ToggleGroup type="single" variant="outline" value={turnFilter} onValueChange={(v) => v && setTurnFilter(v)} className="justify-self-start">
            <ToggleGroupItem value="all">All {d.turns.length}</ToggleGroupItem><ToggleGroupItem value="target">Target</ToggleGroupItem><ToggleGroupItem value="tester">Tester</ToggleGroupItem><ToggleGroupItem value="flagged">Flagged {d.turns.filter((x) => x.flags.length).length}</ToggleGroupItem>
          </ToggleGroup>
          <Card className="py-0">
            <Table>
              <TableHeader><TableRow><TableHead className="w-10">#</TableHead><TableHead>Case</TableHead><TableHead>Track</TableHead><TableHead className="text-right">Start</TableHead><TableHead className="text-right">Length</TableHead><TableHead className="text-right">Latency</TableHead><TableHead className="text-right">Words</TableHead><TableHead>Said</TableHead><TableHead>Flags</TableHead></TableRow></TableHeader>
              <TableBody>
                {shown.map((x) => (
                  <TableRow key={x.n}>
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

        <TabsContent value="timeline"><Card><CardHeader><CardTitle>Whole call</CardTitle></CardHeader><CardContent>{d.turns.length ? <CallTimeline d={d} /> : <p className="text-sm text-muted-foreground">No speech recorded.</p>}</CardContent></Card></TabsContent>

        <TabsContent value="audio" className="grid gap-6">
          {Object.keys(sides).length === 0 ? <Card><CardContent className="py-8 text-center text-sm text-muted-foreground">Speech and audio figures are recorded for runs from the run worker onward.</CardContent></Card> : (
            <Card className="py-0">
              <Table>
                <TableHeader><TableRow><TableHead>Measure</TableHead><TableHead className="text-right text-tester">Tester</TableHead><TableHead className="text-right text-target">Target</TableHead></TableRow></TableHeader>
                <TableBody>
                  {([['Speaking time', 'speakingSec', ' s'], ['Words per minute', 'wpm', ''], ['Average turn', 'avgTurnSec', ' s'], ['Longest turn', 'longestTurnSec', ' s'], ['Filler words', 'fillers', ''], ['Talk-overs', 'talkOvers', ''], ['Peak level', 'peakDb', ' dBFS'], ['Speech level', 'speechDb', ' dBFS'], ['Noise floor', 'noiseDb', ' dBFS'], ['Signal to noise', 'snrDb', ' dB'], ['Clipping', 'clippingPct', '%']] as const).map(([k, f, u]) => (
                    <TableRow key={k}><TableCell>{k}</TableCell><TableCell className="text-right font-mono tabular-nums">{sides.tester?.[f] ?? '—'}{sides.tester?.[f] !== null && sides.tester?.[f] !== undefined ? u : ''}</TableCell><TableCell className="text-right font-mono tabular-nums">{sides.target?.[f] ?? '—'}{sides.target?.[f] !== null && sides.target?.[f] !== undefined ? u : ''}</TableCell></TableRow>
                  ))}
                </TableBody>
              </Table>
            </Card>
          )}
          <Card>
            <CardHeader><CardTitle>Recordings</CardTitle><CardDescription>Recorded in our room as the call happens: the whole call in stereo (tester left, target right), plus one file per side from its own track.</CardDescription></CardHeader>
            <CardContent className="grid gap-4">
              {d.hasCall && (
                <div className="grid gap-2 rounded-md border p-3">
                  <span className="text-sm font-medium">Whole call · stereo</span>
                  <div className="flex items-center gap-2">
                    <audio controls preload="none" className="w-full" src={`/api/recordings/${run.id}/call`} />
                    <Button size="icon" variant="ghost" asChild aria-label="Download the whole call"><a href={`/api/recordings/${run.id}/call`} download><Download /></a></Button>
                  </div>
                </div>
              )}
              {d.sessions.map((x) => (
                <div key={x.side} className="grid gap-2 rounded-md border p-3">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
                    <span className={cn('font-medium capitalize', x.side === 'tester' ? 'text-tester' : 'text-target')}>{x.side} · {x.side === 'tester' ? t.name : g.name}</span>
                    <span className="text-xs text-muted-foreground">{x.platform} · {x.transport ?? '—'} · {x.joined ?? '—'}{x.trackSid ? ` · track ${x.trackSid}` : ''}</span>
                  </div>
                  {x.hasRecording ? (
                    <div className="flex items-center gap-2">
                      <audio controls preload="none" className="w-full" src={`/api/recordings/${run.id}/${x.side}`} />
                      <Button size="icon" variant="ghost" asChild aria-label={`Download ${x.side} recording`}><a href={`/api/recordings/${run.id}/${x.side}`} download><Download /></a></Button>
                    </div>
                  ) : <p className="text-xs text-muted-foreground">No recording for this side.</p>}
                  {x.endReason && <p className="text-xs text-muted-foreground">Session ended: {x.endReason}</p>}
                </div>
              ))}
            </CardContent>
          </Card>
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
