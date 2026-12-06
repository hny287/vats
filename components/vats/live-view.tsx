'use client';

import { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { toast } from 'sonner';
import { CheckCircle2, Circle, Loader2, Square } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { Badge } from '@/components/ui/badge';
import { useData } from '@/components/vats/data-context';
import { stopRun } from '@/lib/server/actions';
import { cn } from '@/lib/utils';
import { ListenLive } from '@/components/vats/listen-live';
import type { Run } from '@/lib/mock';

type Live = {
  status: string; stopping?: boolean; elapsed: number; speaking: Record<string, boolean>; talkOvers: number; p50: number | null; lastLatency: number | null; responses: number;
  currentCase: string | null; doneCases: string[]; markers: number; cases: { key: string; title: string }[];
  sessions: { side: string; platform: string; transport: string | null; joined: string | null; remote_session_id: string | null }[];
  feed: { at: number; kind: string; side: string | null; case: string | null }[];
};
const fmt = (ms: number) => `${String(Math.floor(ms / 60000)).padStart(2, '0')}:${String(Math.floor((ms % 60000) / 1000)).padStart(2, '0')}`;
const BARS = 48;
const LABEL: Record<string, string> = { speech_start: 'started speaking', speech_stop: 'stopped speaking', case_start: 'start_case', case_end: 'end_case' };

function Lane({ name, side, history }: { name: string; side: 'tester' | 'target'; history: boolean[] }) {
  return (
    <div className="grid grid-cols-[minmax(0,140px)_minmax(0,1fr)] items-center gap-3">
      <span className={cn('truncate text-sm font-semibold', side === 'tester' ? 'text-tester' : 'text-target')}>{name}</span>
      <div className="flex h-10 items-center gap-[3px] rounded-md bg-muted px-2" aria-label={`${name} speech activity`}>
        {history.map((on, i) => <span key={i} className={cn('w-full rounded-sm', on ? (side === 'tester' ? 'bg-tester' : 'bg-target') : 'bg-muted-foreground/20')} style={{ height: on ? `${35 + ((i * 37) % 55)}%` : '12%' }} />)}
      </div>
    </div>
  );
}

export function LiveView({ run }: { run: Run }) {
  const { agent } = useData();
  const router = useRouter();
  const t = agent(run.tester), g = agent(run.target);
  const [live, setLive] = useState<Live | null>(null);
  const [error, setError] = useState('');
  const hist = useRef({ tester: Array<boolean>(BARS).fill(false), target: Array<boolean>(BARS).fill(false) });
  const [, tick] = useState(0);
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
        hist.current.tester = [...hist.current.tester.slice(1), !!d.speaking.tester];
        hist.current.target = [...hist.current.target.slice(1), !!d.speaking.target];
        tick((x) => x + 1);
        if (['done', 'stopped', 'error'].includes(d.status)) { router.refresh(); return; }
      } catch (e) { if (!stop) setError(`Lost contact with the server (${(e as Error).message}). Retrying…`); }
      if (!stop) setTimeout(poll, 700);
    };
    void poll();
    return () => { stop = true; };
  }, [run.id, router]);

  const status = live?.status ?? run.status;
  const cases = live?.cases ?? [];
  const caseIdx = cases.findIndex((c) => c.key === live?.currentCase);

  return (
    <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_340px]">
      <div className="grid content-start gap-6">
        {error && <p role="status" className="text-sm text-warn">{error}</p>}
        <Card>
          <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-3">
            <div className="grid gap-1">
              <CardTitle className="flex items-center gap-2">
                {live?.stopping && ['preparing', 'connecting', 'live'].includes(status) ? <><Loader2 className="size-4 animate-spin motion-reduce:animate-none" /> Stopping: ending both sessions…</> : status === 'live' ? <><span className="size-2 animate-pulse rounded-full bg-destructive motion-reduce:animate-none" /> Live · recording</> : <><Loader2 className="size-4 animate-spin motion-reduce:animate-none" /> {status === 'collecting' ? 'Collecting transcripts' : status === 'scoring' ? 'Scoring' : status === 'connecting' ? 'Starting both sessions' : 'Preparing the room'}</>}
              </CardTitle>
              <CardDescription>Room <span className="font-mono">run-{run.id.slice(0, 8)}…</span>{live?.currentCase ? ` · case ${caseIdx + 1} of ${cases.length}: ${cases[caseIdx]?.title ?? live.currentCase}` : ''}</CardDescription>
            </div>
            <div className="font-heading text-3xl font-light tabular-nums">{fmt(live?.elapsed ?? 0)}</div>
          </CardHeader>
          <CardContent className="grid gap-3">
            <Lane name={t.name} side="tester" history={hist.current.tester} />
            <Lane name={g.name} side="target" history={hist.current.target} />
            <div className="flex flex-wrap gap-2 pt-2">
              <Dialog>
                <DialogTrigger asChild><Button variant="destructive" disabled={!!live?.stopping || !['preparing', 'connecting', 'live'].includes(status)}><Square /> {live?.stopping ? 'Stopping…' : 'Stop run'}</Button></DialogTrigger>
                <DialogContent>
                  <DialogHeader><DialogTitle>Stop this run?</DialogTitle><DialogDescription>Both sessions close and the room is deleted. Cases that already finished are still scored.</DialogDescription></DialogHeader>
                  <DialogFooter>
                    <DialogClose asChild><Button variant="outline">Keep running</Button></DialogClose>
                    <DialogClose asChild><Button variant="destructive" onClick={async () => { const r = await stopRun(run.id); if (r.ok) toast('Stopping…', { description: 'Both sessions end now; everything recorded so far is scored, including the case in progress.' }); else toast.error(r.error); }}>Stop run</Button></DialogClose>
                  </DialogFooter>
                </DialogContent>
              </Dialog>
            </div>
          </CardContent>
        </Card>
        <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
          {[['Latency p50, so far', live?.p50 !== null && live?.p50 !== undefined ? `${live.p50} ms` : '—'], ['Last response', live?.lastLatency !== null && live?.lastLatency !== undefined ? `${live.lastLatency} ms` : '—'], ['Talk-overs', String(live?.talkOvers ?? 0)], ['Markers received', `${live?.markers ?? 0} of ${cases.length * 2}`]].map(([k, v]) => (
            <Card key={k} className="gap-1 py-4"><CardContent className="grid gap-1"><span className="text-xs text-muted-foreground">{k}</span><span className="font-heading text-2xl font-light tabular-nums">{v}</span></CardContent></Card>
          ))}
        </div>
        <Card>
          <CardHeader><CardTitle>Listen in</CardTitle><CardDescription>Join the room hidden and listen-only. The agents cannot hear you or see you.</CardDescription></CardHeader>
          <CardContent><ListenLive runId={run.id} live={['connecting', 'live'].includes(status)} /></CardContent>
        </Card>
        <Card>
          <CardHeader><CardTitle>Sessions</CardTitle><CardDescription>Each side is its own track in the room; VAD runs on each.</CardDescription></CardHeader>
          <CardContent className="grid gap-3 text-sm md:grid-cols-2">
            {(['tester', 'target'] as const).map((side) => {
              const s = live?.sessions.find((x) => x.side === side);
              const a = side === 'tester' ? t : g;
              return (
                <div key={side} className="grid gap-1 rounded-md border p-3">
                  <span className="font-medium"><span className="capitalize">{side}</span>: {a.name}</span>
                  <span className="text-xs text-muted-foreground">{s ? `${s.platform} · started by REST · ${s.transport} · ${s.joined}${s.remote_session_id ? ` · ${s.remote_session_id.slice(0, 12)}` : ''}` : 'connecting…'}</span>
                  <span className="text-xs text-muted-foreground">{live?.speaking[side] ? 'speaking now' : 'listening'}</span>
                </div>
              );
            })}
          </CardContent>
        </Card>
      </div>
      <div className="grid content-start gap-6">
        <Card>
          <CardHeader><CardTitle>Cases</CardTitle></CardHeader>
          <CardContent>
            <ol className="grid gap-2 text-sm">
              {cases.map((c) => {
                const done = live?.doneCases.includes(c.key), now = live?.currentCase === c.key;
                return (
                  <li key={c.key} className={cn('flex items-start gap-2', !done && !now && 'text-muted-foreground')}>
                    {done ? <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-ok" /> : now ? <Loader2 className="mt-0.5 size-4 shrink-0 animate-spin text-primary motion-reduce:animate-none" /> : <Circle className="mt-0.5 size-4 shrink-0" />}
                    <span><span className="font-mono text-xs">{c.key}</span> {c.title}</span>
                  </li>
                );
              })}
            </ol>
          </CardContent>
        </Card>
        <Card>
          <CardHeader><CardTitle>Events</CardTitle></CardHeader>
          <CardContent>
            <ul className="grid gap-2 text-sm">
              {(live?.feed ?? []).map((e, i) => (
                <li key={`${e.at}${e.kind}${i}`} className="grid grid-cols-[44px_minmax(0,1fr)] gap-2">
                  <span className="font-mono text-xs text-muted-foreground">{fmt(e.at)}</span>
                  <span className={cn(e.kind.startsWith('case') && 'text-primary', e.side === 'tester' && !e.kind.startsWith('case') && 'text-tester', e.side === 'target' && 'text-target')}>{e.kind.startsWith('case') ? `${LABEL[e.kind]}(${e.case})` : `${e.side} ${LABEL[e.kind]}`}</span>
                </li>
              ))}
              {!live?.feed.length && <li className="text-muted-foreground">Waiting for the first words…</li>}
            </ul>
            <Badge variant="outline" className="mt-4">Live from the observer</Badge>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
