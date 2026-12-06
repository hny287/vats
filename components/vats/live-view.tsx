'use client';

import { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { toast } from 'sonner';
import { Check, Loader2, Mic, Square, Waypoints } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { useData } from '@/components/vats/data-context';
import { stopRun } from '@/lib/server/actions';
import { cn } from '@/lib/utils';
import { ListenLive, type Levels } from '@/components/vats/listen-live';
import { LiveTimeline, type Mark, type Seg } from '@/components/vats/live-timeline';
import type { Run } from '@/lib/mock';

type Live = {
  status: string; stopping?: boolean; elapsed: number; speaking: Record<string, boolean>; talkOvers: number; p50: number | null; lastLatency: number | null; responses: number;
  currentCase: string | null; doneCases: string[]; markers: number; cases: { key: string; title: string }[];
  sessions: { side: string; platform: string; transport: string | null; joined: string | null; remote_session_id: string | null }[];
  segments: Seg[]; marks: Mark[];
  feed: { at: number; kind: string; side: string | null; case: string | null }[];
};
const fmt = (ms: number) => `${String(Math.floor(ms / 60000)).padStart(2, '0')}:${String(Math.floor((ms % 60000) / 1000)).padStart(2, '0')}`;
const LABEL: Record<string, string> = { speech_start: 'started speaking', speech_stop: 'stopped speaking', case_start: 'start_case', case_end: 'end_case' };
const PHASE: Record<string, string> = { preparing: 'Preparing the room', connecting: 'Starting both sessions', live: 'Live', collecting: 'Collecting transcripts', scoring: 'Scoring' };
const RUNNING = ['preparing', 'connecting', 'live'];

export function LiveView({ run }: { run: Run }) {
  const { agent } = useData();
  const router = useRouter();
  const t = agent(run.tester), g = agent(run.target);
  const [live, setLive] = useState<Live | null>(null);
  const [error, setError] = useState('');
  const [levels, setLevels] = useState<Levels>({});
  const lastStatus = useRef<string>(run.status);

  useEffect(() => {
    let stop = false;
    const poll = async () => {
      try {
        const r = await fetch(`/api/runs/${run.id}/live`, { cache: 'no-store' });
        if (!r.ok) throw new Error(`${r.status}`);
        const d = (await r.json()) as Live;
        if (stop) return;
        if (d.status !== lastStatus.current) { lastStatus.current = d.status; router.refresh(); }
        setLive(d); setError('');
        if (['done', 'stopped', 'error'].includes(d.status)) { router.refresh(); return; }
      } catch (e) { if (!stop) setError(`Lost contact with the server (${(e as Error).message}). Retrying…`); }
      if (!stop) setTimeout(poll, 700);
    };
    void poll();
    return () => { stop = true; };
  }, [run.id, router]);

  const status = live?.status ?? run.status;
  const cases = live?.cases ?? [];
  const done = live?.doneCases ?? [];
  const current = live?.currentCase ?? null;
  const caseIdx = cases.findIndex((c) => c.key === current);
  const stopping = !!live?.stopping && RUNNING.includes(status);

  return (
    <div className="grid gap-6">
      {error && <p role="status" className="text-sm text-warn">{error}</p>}

      {/* status bar: phase, current case, progress, clock and actions */}
      <Card className="gap-0 py-0">
        <div className="flex flex-wrap items-center gap-x-6 gap-y-4 p-6">
          <div className="flex items-center gap-3">
            {status === 'live' && !stopping
              ? <span className="relative flex size-3"><span className="absolute inline-flex size-full animate-ping rounded-full bg-destructive/60 motion-reduce:animate-none" /><span className="relative inline-flex size-3 rounded-full bg-destructive" /></span>
              : <Loader2 className="size-4 animate-spin text-primary motion-reduce:animate-none" />}
            <div>
              <p className="font-heading text-xl font-semibold">{stopping ? 'Stopping: ending both sessions' : PHASE[status] ?? status}{status === 'live' && !stopping ? ' · recording' : ''}</p>
              <p className="text-sm text-muted-foreground">
                {current ? <>Case {caseIdx + 1} of {cases.length}: <span className="text-foreground">{cases[caseIdx]?.title ?? current}</span></> : <>Room <span className="font-mono">run-{run.id.slice(0, 8)}</span></>}
              </p>
            </div>
          </div>
          <div className="ml-auto flex items-center gap-4">
            <span className="font-mono text-3xl font-medium tabular-nums">{fmt(live?.elapsed ?? 0)}</span>
            <Dialog>
              <DialogTrigger asChild><Button variant="destructive" disabled={stopping || !RUNNING.includes(status)}><Square className="fill-current" /> {stopping ? 'Stopping…' : 'Stop run'}</Button></DialogTrigger>
              <DialogContent>
                <DialogHeader><DialogTitle>Stop this run?</DialogTitle><DialogDescription>Both sessions close and the room is deleted. Everything recorded so far is still scored, including the case in progress.</DialogDescription></DialogHeader>
                <DialogFooter>
                  <DialogClose asChild><Button variant="outline">Keep running</Button></DialogClose>
                  <DialogClose asChild><Button variant="destructive" onClick={async () => { const r = await stopRun(run.id); if (r.ok) toast('Stopping…', { description: 'Both sessions end now; everything recorded so far is scored.' }); else toast.error(r.error); }}>Stop run</Button></DialogClose>
                </DialogFooter>
              </DialogContent>
            </Dialog>
          </div>
        </div>
        {/* case progress: one segment per case */}
        <div className="flex gap-1 px-6 pb-5" aria-label={`${done.length} of ${cases.length} cases finished`}>
          {cases.map((c) => <span key={c.key} title={`${c.key} ${c.title}`} className={cn('h-1.5 flex-1 rounded-full transition-colors', done.includes(c.key) ? 'bg-ok' : c.key === current ? 'animate-pulse bg-primary motion-reduce:animate-none' : 'bg-muted')} />)}
        </div>
      </Card>

      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_340px]">
        <div className="grid content-start gap-6">
          {/* the call, live */}
          <Card>
            <CardHeader className="flex flex-row flex-wrap items-start justify-between gap-3">
              <div className="grid gap-1"><CardTitle>The call</CardTitle><CardDescription>Speech on each side&apos;s own track, as the observer hears it. Listening adds each side&apos;s live audio level.</CardDescription></div>
            </CardHeader>
            <CardContent className="grid gap-6">
              <LiveTimeline names={{ tester: t.name, target: g.name }} segments={live?.segments ?? []} marks={live?.marks ?? []} elapsed={live?.elapsed ?? 0} running={status === 'live'} levels={levels} />
              <div className="rounded-lg border bg-muted/40 p-4">
                <ListenLive runId={run.id} live={['connecting', 'live'].includes(status)} onLevels={setLevels} />
              </div>
            </CardContent>
          </Card>

          {/* figures */}
          <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
            {[
              ['Latency p50, so far', live?.p50 != null ? `${live.p50}` : '—', live?.p50 != null ? 'ms' : '', `${live?.responses ?? 0} responses`],
              ['Last response', live?.lastLatency != null ? `${live.lastLatency}` : '—', live?.lastLatency != null ? 'ms' : '', 'gap after the tester'],
              ['Talk-overs', String(live?.talkOvers ?? 0), '', 'target cut in'],
              ['Markers', `${live?.markers ?? 0}`, `/ ${cases.length * 2}`, 'start_case / end_case'],
            ].map(([k, v, u, hint]) => (
              <Card key={k} className="gap-1 py-4">
                <CardContent className="grid gap-1">
                  <span className="text-xs text-muted-foreground">{k}</span>
                  <span className="text-3xl font-medium tabular-nums">{v}<span className="ml-1 text-sm font-normal text-muted-foreground">{u}</span></span>
                  <span className="text-xs text-muted-foreground">{hint}</span>
                </CardContent>
              </Card>
            ))}
          </div>

          {/* sessions */}
          <div className="grid gap-4 md:grid-cols-2">
            {(['tester', 'target'] as const).map((side) => {
              const s = live?.sessions.find((x) => x.side === side);
              const a = side === 'tester' ? t : g;
              const on = !!live?.speaking[side];
              return (
                <Card key={side} className="gap-2 py-4">
                  <CardContent className="grid gap-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs capitalize text-muted-foreground">{side}</span>
                      <span className={cn('flex items-center gap-1.5 rounded-full px-2 py-0.5 text-xs', on ? (side === 'tester' ? 'bg-tester/10 text-tester' : 'bg-target/10 text-target') : 'bg-muted text-muted-foreground')}><Mic className="size-3" />{on ? 'speaking' : 'listening'}</span>
                    </div>
                    <p className={cn('truncate font-semibold', side === 'tester' ? 'text-tester' : 'text-target')}>{a.name}</p>
                    <p className="flex flex-wrap gap-x-2 text-xs text-muted-foreground">
                      {s ? <><span>{s.platform}</span><span>{s.transport}</span><span>{s.joined}</span>{s.remote_session_id && <span className="font-mono">{s.remote_session_id.slice(0, 12)}</span>}</> : <span>connecting…</span>}
                    </p>
                  </CardContent>
                </Card>
              );
            })}
          </div>
        </div>

        <div className="grid content-start gap-6">
          {/* cases as a stepper */}
          <Card>
            <CardHeader><CardTitle>Cases</CardTitle><CardDescription>{done.length} of {cases.length} finished</CardDescription></CardHeader>
            <CardContent>
              <ol className="relative grid gap-4 before:absolute before:top-2 before:bottom-2 before:left-[11px] before:w-px before:bg-border">
                {cases.map((c) => {
                  const isDone = done.includes(c.key), now = current === c.key;
                  return (
                    <li key={c.key} className="relative grid grid-cols-[24px_minmax(0,1fr)] gap-3 text-sm">
                      <span className={cn('relative z-10 grid size-6 place-items-center rounded-full border bg-card text-[10px] font-mono', isDone && 'border-ok bg-ok text-white', now && 'border-primary text-primary ring-4 ring-primary/15')}>
                        {isDone ? <Check className="size-3.5" /> : now ? <Loader2 className="size-3.5 animate-spin motion-reduce:animate-none" /> : c.key.replace('c', '')}
                      </span>
                      <span className={cn('pt-0.5', !isDone && !now && 'text-muted-foreground', now && 'font-medium')}><span className="font-mono text-xs text-muted-foreground">{c.key}</span> {c.title}</span>
                    </li>
                  );
                })}
              </ol>
            </CardContent>
          </Card>

          {/* events */}
          <Card>
            <CardHeader><CardTitle>Events</CardTitle><CardDescription>Live from the observer</CardDescription></CardHeader>
            <CardContent>
              <ul className="grid gap-2.5 text-sm">
                {(live?.feed ?? []).map((e, i) => {
                  const isCase = e.kind.startsWith('case');
                  return (
                    <li key={`${e.at}${e.kind}${i}`} className="grid grid-cols-[44px_14px_minmax(0,1fr)] items-center gap-2">
                      <span className="font-mono text-xs text-muted-foreground">{fmt(e.at)}</span>
                      {isCase ? <Waypoints className="size-3.5 text-primary" /> : <span className={cn('mx-auto size-2 rounded-full', e.side === 'tester' ? 'bg-tester' : 'bg-target', e.kind === 'speech_stop' && 'opacity-30')} />}
                      <span className={cn(isCase && 'font-medium text-primary', !isCase && e.kind === 'speech_stop' && 'text-muted-foreground')}>{isCase ? `${LABEL[e.kind]}(${e.case})` : `${e.side} ${LABEL[e.kind]}`}</span>
                    </li>
                  );
                })}
                {!live?.feed.length && <li className="text-muted-foreground">Waiting for the first words…</li>}
              </ul>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
