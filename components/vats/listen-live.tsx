'use client';

import { useEffect, useRef, useState } from 'react';
import { Room, RoomEvent, Track, type RemoteParticipant } from 'livekit-client';
import { Headphones, Loader2, PhoneOff } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Slider } from '@/components/ui/slider';
import { listenToken } from '@/lib/server/listen';

const SIDES = ['tester', 'target'] as const;

/** Joins the run's LiveKit room hidden and listen-only; each side is its own track with its own volume. */
export function ListenLive({ runId, live }: { runId: string; live: boolean }) {
  const room = useRef<Room | null>(null);
  const box = useRef<HTMLDivElement>(null);
  const [state, setState] = useState<'off' | 'joining' | 'on'>('off');
  const [vol, setVol] = useState<Record<string, number>>({ tester: 1, target: 1 });
  const [heard, setHeard] = useState<string[]>([]);

  const leave = () => { void room.current?.disconnect(); room.current = null; setState('off'); setHeard([]); };
  useEffect(() => () => { void room.current?.disconnect(); }, []);
  useEffect(() => { if (!live && room.current) leave(); }, [live]);

  const join = async () => {
    setState('joining');
    const t = await listenToken(runId);
    if (!t.ok) { toast.error(t.error); setState('off'); return; }
    const r = new Room({ adaptiveStream: false });
    r.on(RoomEvent.TrackSubscribed, (track, _pub, p: RemoteParticipant) => {
      if (track.kind !== Track.Kind.Audio) return;
      const el = track.attach(); box.current?.appendChild(el);
      p.setVolume(vol[p.identity] ?? 1);
      setHeard((h) => (h.includes(p.identity) ? h : [...h, p.identity]));
    });
    r.on(RoomEvent.TrackUnsubscribed, (track) => track.detach().forEach((el) => el.remove()));
    r.on(RoomEvent.Disconnected, () => { room.current = null; setState('off'); setHeard([]); });
    try {
      await r.connect(t.url, t.token, { autoSubscribe: true });
      await r.startAudio(); // the click counts as the user gesture browsers require for sound
      room.current = r; setState('on');
    } catch (e) { toast.error(`Could not join the room: ${(e as Error).message}`); setState('off'); }
  };
  const setSide = (side: string, v: number) => {
    setVol((x) => ({ ...x, [side]: v }));
    room.current?.remoteParticipants.forEach((p) => { if (p.identity === side) p.setVolume(v); });
  };

  return (
    <div className="grid gap-3">
      <div ref={box} hidden />
      {state === 'on' ? (
        <>
          <div className="flex items-center justify-between gap-2"><span className="flex items-center gap-2 text-sm"><span className="size-2 animate-pulse rounded-full bg-destructive" /> Listening live · hidden from the agents</span><Button size="sm" variant="outline" onClick={leave}><PhoneOff /> Stop listening</Button></div>
          {SIDES.map((s) => (
            <div key={s} className="grid grid-cols-[64px_minmax(0,1fr)_56px] items-center gap-3 text-sm">
              <span className="capitalize">{s}</span>
              <Slider min={0} max={1} step={0.05} value={[vol[s]]} onValueChange={([v]) => setSide(s, v)} aria-label={`${s} volume`} />
              <span className="text-right text-xs text-muted-foreground">{heard.includes(s) ? `${Math.round(vol[s] * 100)}%` : 'no audio'}</span>
            </div>
          ))}
        </>
      ) : (
        <Button variant="outline" className="justify-self-start" disabled={!live || state === 'joining'} onClick={join}>{state === 'joining' ? <><Loader2 className="animate-spin" /> Joining…</> : <><Headphones /> Listen live</>}</Button>
      )}
      {!live && <p className="text-xs text-muted-foreground">Available while the run is live. Afterwards, each side&apos;s recording is in the report.</p>}
    </div>
  );
}
