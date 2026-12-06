'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { Download } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Scrubber } from '@/components/audio-ui/scrubber';
import { Waveform, WaveformMarker, WaveformRegion } from '@/components/audio-ui/waveform';
import { createSource } from '@/components/audio-ui/primitive';

const BUCKETS = 800;

/** Peak amplitude (0-1) per slice of the file, mixed across channels. */
async function peaksOf(src: string): Promise<{ peaks: number[]; duration: number }> {
  const res = await fetch(src);
  if (!res.ok) throw new Error(`Recording unavailable (${res.status}).`);
  const ctx = new AudioContext();
  try {
    const buf = await ctx.decodeAudioData(await res.arrayBuffer());
    const chans = Array.from({ length: buf.numberOfChannels }, (_, c) => buf.getChannelData(c));
    const size = Math.max(1, Math.floor(buf.length / BUCKETS));
    const peaks = Array.from({ length: Math.ceil(buf.length / size) }, (_, b) => {
      let m = 0;
      for (const ch of chans) for (let i = b * size, e = Math.min(ch.length, i + size); i < e; i++) m = Math.max(m, Math.abs(ch[i]));
      return m;
    });
    const top = Math.max(...peaks, 1e-6);
    return { peaks: peaks.map((p) => p / top), duration: buf.duration };
  } finally { void ctx.close(); }
}

/** A recording as a seekable waveform (audio/ui), with the run's case segments marked on it. */
export function RecordingPlayer({ src, label, tone, segments = [] }: { src: string; label: string; tone: 'tester' | 'target' | 'call'; segments?: { key: string; start: number; end: number }[] }) {
  const audio = useRef<HTMLAudioElement>(null);
  const position = useMemo(() => createSource(0), []);
  const [wave, setWave] = useState<{ peaks: number[]; duration: number } | null>(null);
  const [error, setError] = useState('');
  const [playing, setPlaying] = useState(false);

  useEffect(() => {
    let live = true;
    peaksOf(src).then((w) => live && setWave(w), (e: Error) => live && setError(e.message));
    return () => { live = false; };
  }, [src]);

  // Follow playback every frame while playing; timeupdate alone is too coarse for a playhead.
  useEffect(() => {
    if (!playing) return;
    let raf = 0;
    const tick = () => { if (audio.current) position.set(audio.current.currentTime); raf = requestAnimationFrame(tick); };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [playing, position]);

  const seek = (s: number) => { if (audio.current) audio.current.currentTime = s; position.set(s); };
  const toggle = (p: boolean) => { if (!audio.current) return; if (p) void audio.current.play(); else audio.current.pause(); };
  // The tester side draws in its own colour; the target and the mix use the primary blue.
  const colour = tone === 'tester' ? '[--primary:var(--tester)]' : '';

  return (
    <div className={`grid gap-2 ${colour}`}>
      <audio ref={audio} src={src} preload="metadata" onPlay={() => setPlaying(true)} onPause={() => setPlaying(false)} onEnded={() => { setPlaying(false); position.set(0); }} />
      {error ? <p className="text-xs text-destructive">{error}</p> : !wave ? (
        <div className="h-20 animate-pulse rounded-lg bg-muted" aria-label="Loading waveform" />
      ) : (
        <Waveform values={wave.peaks} duration={wave.duration} source={position} onValueChange={seek} variant="playhead" aria-label={`${label} waveform`}>
          {segments.map((s) => (
            <WaveformRegion key={s.key} region={s.key} value={[s.start / 1000, Math.min(wave.duration, s.end / 1000)]} />
          ))}
          {segments.map((s) => <WaveformMarker key={`m-${s.key}`} value={s.start / 1000}>{s.key}</WaveformMarker>)}
        </Waveform>
      )}
      <div className="flex items-center gap-2">
        <Scrubber source={position} duration={wave?.duration ?? 1} playing={playing} onPlayingChange={toggle} onSeek={seek} aria-label={`Seek ${label}`} />
        <Button size="icon" variant="ghost" asChild aria-label={`Download ${label}`}><a href={src} download><Download /></a></Button>
      </div>
    </div>
  );
}
