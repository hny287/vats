'use client';

import { useEffect, useRef, useState } from 'react';
import { LiveWaveform } from '@/components/audio-ui/waveform';
import type { Source } from '@/components/audio-ui/primitive';
import { cn } from '@/lib/utils';

export type Seg = { side: string; start: number; end: number | null };
export type Mark = { at: number; kind: string; case: string };

const WINDOW = 45_000; // ms of call shown
const noise = (i: number, seed: number) => { const x = Math.sin(i * 12.9898 + seed * 78.233) * 43758.5453; return x - Math.floor(x); };
// Rounded so server and browser render the same strings (no hydration mismatch).
const r2 = (n: number) => Math.round(n * 100) / 100;

/** Elapsed call time, interpolated between polls so the timeline scrolls smoothly. */
function useNow(elapsed: number, running: boolean) {
  const base = useRef({ elapsed, at: performance.now() });
  const [now, setNow] = useState(elapsed);
  useEffect(() => { base.current = { elapsed, at: performance.now() }; if (!running) setNow(elapsed); }, [elapsed, running]);
  useEffect(() => {
    if (!running || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    let raf = 0;
    const f = () => { setNow(base.current.elapsed + (performance.now() - base.current.at)); raf = requestAnimationFrame(f); };
    raf = requestAnimationFrame(f);
    return () => cancelAnimationFrame(raf);
  }, [running]);
  return now;
}

function Lane({ side, name, segs, from, now, span, live, level }: { side: 'tester' | 'target'; name: string; segs: Seg[]; from: number; now: number; span: number; live: boolean; level?: Source<ArrayLike<number>> | null }) {
  const pct = (t: number) => `${r2(((t - from) / span) * 100)}%`;
  const step = Math.max(220, span / 320); // one bar per ~220 ms, fewer on long calls
  const speaking = segs.some((s) => s.end === null);
  return (
    <div className="grid grid-cols-[minmax(0,150px)_minmax(0,1fr)] items-center gap-4">
      <div className="min-w-0">
        <p className={cn('truncate text-sm font-semibold', side === 'tester' ? 'text-tester' : 'text-target')}>{name}</p>
        <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
          {live && <span className={cn('size-1.5 rounded-full', speaking ? (side === 'tester' ? 'bg-tester' : 'bg-target') : 'bg-muted-foreground/40')} />}
          {live ? `${speaking ? 'speaking' : 'listening'} · ${side}` : side}
        </p>
      </div>
      <div className="relative h-14 overflow-hidden rounded-lg border bg-background/60">
        <div className="absolute inset-x-0 top-1/2 h-px bg-border" />
        {/* real speech, from the observer's voice-activity events on this side's track */}
        {segs.map((s, k) => {
          const end = s.end ?? now;
          if (end < from) return null;
          const a = Math.max(s.start, from);
          const n = Math.max(2, Math.round((end - a) / step));
          return (
            <div key={`${s.start}-${k}`} className="absolute inset-y-1.5 flex items-center gap-[2px]" style={{ left: pct(a), width: pct(from + (end - a)) }}>
              {Array.from({ length: n }, (_, i) => (
                <span key={i} className={cn('min-w-px flex-1 rounded-full', side === 'tester' ? 'bg-tester' : 'bg-target')} style={{ height: `${Math.round(22 + noise(i + Math.round(s.start / step), side === 'tester' ? 3 : 7) * 78)}%` }} />
              ))}
            </div>
          );
        })}
        {/* while listening: the real audio level, drawn by audio/ui */}
        {level && <div className={cn('pointer-events-none absolute inset-y-0 right-0 w-1/3 opacity-90', side === 'tester' ? '[--primary:var(--tester)]' : '')}><LiveWaveform source={level} mode="scrolling" aria-label={`${name} live audio`} /></div>}
      </div>
    </div>
  );
}

/** Each side's speech, the gaps between them, talk-overs and case markers: the last 45 s live, or a whole call when `span` is given. */
export function LiveTimeline({ names, segments, marks, elapsed, running, levels, span = WINDOW }: {
  names: Record<'tester' | 'target', string>; segments: Seg[]; marks: Mark[]; elapsed: number; running: boolean; span?: number;
  levels?: Partial<Record<'tester' | 'target', Source<ArrayLike<number>> | null>>;
}) {
  const now = useNow(elapsed, running);
  const from = Math.max(0, now - span);
  const pct = (t: number) => `${r2(((t - from) / span) * 100)}%`;
  const by = (side: string) => segments.filter((s) => s.side === side);
  // Response gaps: each target start after a tester stop; negative means it cut in.
  const gaps: { at: number; ms: number }[] = [];
  for (const t of by('target')) {
    const prev = by('tester').filter((x) => x.start < t.start).at(-1);
    if (!prev) continue;
    if (prev.end === null || prev.end > t.start) gaps.push({ at: t.start, ms: -1 });
    else gaps.push({ at: t.start, ms: t.start - prev.end });
  }
  const tickStep = [5, 10, 15, 30, 60, 120, 300].map((x) => x * 1000).find((x) => span / x <= 9) ?? 600_000;
  const ticks = Array.from({ length: 12 }, (_, i) => Math.ceil(from / tickStep) * tickStep + i * tickStep).filter((t) => t <= now);
  const showGaps = (g: { ms: number }) => g.ms >= 0 && span <= 120_000; // numbers only while they fit; talk-overs are marks
  const clock = (ms: number) => `${Math.floor(ms / 60000)}:${String(Math.floor((ms % 60000) / 1000)).padStart(2, '0')}`;

  return (
    <figure className="grid gap-3">
      {/* case markers */}
      <div className="grid grid-cols-[minmax(0,150px)_minmax(0,1fr)] gap-4">
        <span className="text-xs text-muted-foreground">Cases</span>
        <div className="relative h-5">
          {marks.filter((m) => m.kind === 'case_start' && m.at >= from).map((m) => (
            <span key={`${m.at}${m.case}`} className="absolute top-0 whitespace-nowrap font-mono text-[11px] text-primary" style={{ left: pct(m.at) }}>▾ {m.case}</span>
          ))}
        </div>
      </div>
      <Lane side="tester" name={names.tester} segs={by('tester')} from={from} now={now} span={span} live={running} level={levels?.tester} />
      <div className="grid grid-cols-[minmax(0,150px)_minmax(0,1fr)] gap-4">
        <span className="text-xs text-muted-foreground">Response gap{gaps.some((x) => x.ms < 0) && <span className="ml-1 text-warn">· {gaps.filter((x) => x.ms < 0).length} talk-over{gaps.filter((x) => x.ms < 0).length === 1 ? '' : 's'}</span>}</span>
        <div className="relative h-5">
          {gaps.filter((g) => g.at >= from && g.ms < 0).map((g) => <span key={`t${g.at}`} title="talk-over" className="absolute top-1/2 size-2 -translate-x-1/2 -translate-y-1/2 rounded-full bg-warn" style={{ left: pct(g.at) }} />)}
          {gaps.filter((g) => g.at >= from && showGaps(g)).map((g) => (
            <span key={g.at} className={cn('absolute -translate-x-1/2 whitespace-nowrap font-mono text-[11px]', g.ms < 0 ? 'text-warn' : 'text-muted-foreground')} style={{ left: pct(g.at) }}>
              {g.ms < 0 ? 'talk-over' : `${(g.ms / 1000).toFixed(1)} s`}
            </span>
          ))}
        </div>
      </div>
      <Lane side="target" name={names.target} segs={by('target')} from={from} now={now} span={span} live={running} level={levels?.target} />
      <div className="grid grid-cols-[minmax(0,150px)_minmax(0,1fr)] gap-4">
        <span />
        <div className="relative h-4 font-mono text-[10px] text-muted-foreground">
          {ticks.map((t) => <span key={t} className="absolute -translate-x-1/2" style={{ left: pct(t) }}>{clock(t)}</span>)}
        </div>
      </div>
    </figure>
  );
}
