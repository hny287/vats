'use client';

import { useEffect, useRef, useState } from 'react';
import { Room, RoomEvent, Track } from 'livekit-client';
import { Loader2, Mic, MicOff, Phone, PhoneOff } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { getTalk, startTalk, stopTalk, talkToken, type TalkView } from '@/lib/server/talk';
import { cn } from '@/lib/utils';

/**
 * Talk to this agent from the browser: the worker puts the agent in a LiveKit room, the browser joins as the caller
 * (microphone in, agent's voice out). Live transcript below. Uses real platform minutes; ends on Stop or after 10 min.
 */
export function TalkPanel({ agentId, agentName }: { agentId: string; agentName: string }) {
  const [id, setId] = useState<string | null>(null);
  const [view, setView] = useState<TalkView | null>(null);
  const [muted, setMuted] = useState(false);
  const [busy, setBusy] = useState(false);
  const room = useRef<Room | null>(null);
  const audioBox = useRef<HTMLDivElement>(null);
  const joining = useRef(false);
  const tail = useRef<HTMLDivElement>(null);

  const leaveRoom = () => { void room.current?.disconnect(); room.current = null; };
  useEffect(() => () => leaveRoom(), []);

  // Follow the session: status and transcript once a second while it runs.
  useEffect(() => {
    if (!id) return;
    let stop = false;
    const tick = async () => {
      const r = await getTalk(id);
      if (stop) return;
      if (!r.ok) { toast.error(r.error); return; }
      setView(r.data);
      if (r.data.status === 'live' && !room.current && !joining.current) void join(id);
      if (['ended', 'error'].includes(r.data.status)) { leaveRoom(); return; }
      setTimeout(tick, 1000);
    };
    void tick();
    return () => { stop = true; };
  }, [id]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { tail.current?.scrollIntoView({ block: 'nearest' }); }, [view?.transcript.length]);

  const join = async (sid: string) => {
    joining.current = true;
    try {
      const t = await talkToken(sid);
      if (!t.ok) { toast.error(t.error); return; }
      const r = new Room({ adaptiveStream: false, audioCaptureDefaults: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } });
      r.on(RoomEvent.TrackSubscribed, (track) => { if (track.kind === Track.Kind.Audio) audioBox.current?.appendChild(track.attach()); });
      r.on(RoomEvent.TrackUnsubscribed, (track) => track.detach().forEach((el) => el.remove()));
      await r.connect(t.data.url, t.data.token);
      await r.localParticipant.setMicrophoneEnabled(true);
      room.current = r;
    } catch (e) {
      toast.error(`Could not join: ${(e as Error).message}. Allow the microphone for this site and try again.`);
    } finally { joining.current = false; }
  };

  const start = async () => {
    setBusy(true); setView(null);
    // Ask for the microphone first, so a refusal shows before any platform minutes are used.
    // The browser shows its own "allow microphone?" prompt here; say exactly why when it can't.
    try {
      if (!navigator.mediaDevices?.getUserMedia) throw Object.assign(new Error(), { name: 'Insecure' });
      (await navigator.mediaDevices.getUserMedia({ audio: true })).getTracks().forEach((t) => t.stop());
    } catch (e) {
      setBusy(false);
      const n = (e as Error).name;
      toast.error(n === 'NotAllowedError' ? 'The microphone is blocked for this site. Allow it in the site settings (the icon left of the address), then try again.'
        : n === 'NotFoundError' ? 'No microphone was found on this device.'
        : n === 'Insecure' ? 'The microphone only works on a secure (https) page. Open VATS through its https address.'
        : `The microphone could not start: ${(e as Error).message || n}`);
      return;
    }
    const r = await startTalk(agentId);
    setBusy(false);
    if (!r.ok) { toast.error(r.error); return; }
    setId(r.data);
  };
  const stop = async () => { if (!id) return; setBusy(true); leaveRoom(); await stopTalk(id); setBusy(false); };
  const toggleMute = async () => { const next = !muted; await room.current?.localParticipant.setMicrophoneEnabled(!next); setMuted(next); };

  const running = !!view && ['queued', 'connecting', 'live'].includes(view.status);
  const status = !view ? (id ? 'Starting…' : null) : view.status === 'queued' ? 'Waiting for a free LiveKit room…' : view.status === 'connecting' ? `Connecting to ${agentName}…`
    : view.status === 'live' ? (room.current ? 'Live: talk now' : 'Joining…') : view.status === 'error' ? `Failed: ${view.error ?? 'unknown error'}` : `Ended${view.endReason ? `: ${view.endReason}` : ''}`;

  return (
    <Card>
      <CardHeader className="flex flex-row flex-wrap items-start justify-between gap-3">
        <div className="grid gap-1"><CardTitle>Talk to this agent</CardTitle>
          <CardDescription>Your microphone goes to {agentName} through its own LiveKit room, exactly as a tester would be heard; you hear its reply. Uses real platform minutes. Ends on Stop or after 10 minutes.</CardDescription></div>
        <div className="flex gap-2">
          {running && view?.status === 'live' && <Button variant="outline" onClick={() => void toggleMute()} aria-pressed={muted}>{muted ? <><MicOff /> Unmute</> : <><Mic /> Mute</>}</Button>}
          {running ? <Button variant="destructive" disabled={busy} onClick={() => void stop()}><PhoneOff /> Stop</Button>
            : <Button disabled={busy} onClick={() => void start()}>{busy ? <Loader2 className="animate-spin" /> : <Phone />} {view ? 'Talk again' : 'Start talking'}</Button>}
        </div>
      </CardHeader>
      {(status || view?.transcript.length) && (
        <CardContent className="grid gap-3">
          {status && <p className={cn('flex items-center gap-2 text-sm', view?.status === 'error' ? 'text-destructive' : 'text-muted-foreground')}>
            {running && <span className={cn('size-2 rounded-full', view?.status === 'live' && room.current ? 'animate-pulse bg-destructive' : 'bg-muted-foreground')} />}{status}
            {view?.cost !== null && view?.cost !== undefined && <span> · cost ${view.cost.toFixed(4)} (from the platform)</span>}</p>}
          {!!view?.transcript.length && (
            <div className="grid max-h-80 gap-2 overflow-y-auto border p-3 text-sm">
              {view.transcript.map((l, i) => (
                <div key={i} className={cn('grid gap-0.5', l.who === 'you' && 'justify-items-end text-right')}>
                  <span className="text-xs text-muted-foreground">{l.who === 'you' ? 'You' : agentName} · {(l.at / 1000).toFixed(1)} s</span>
                  <span className={cn('max-w-[80%] px-3 py-1.5', l.who === 'you' ? 'bg-primary text-primary-foreground' : 'bg-muted')}>{l.text}</span>
                </div>
              ))}
              <div ref={tail} />
            </div>
          )}
        </CardContent>
      )}
      <div ref={audioBox} className="hidden" />
    </Card>
  );
}
