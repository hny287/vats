'use client';

import { useEffect, useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight, Pause, Play, RotateCcw } from 'lucide-react';
import { cn } from '@/lib/utils';

/**
 * The whole system in one interactive map: who uses VATS, what runs on your server (docker/compose.yml), what it
 * connects to, and every connection. Click or hover a box to see what it does and what it talks to; hover a line
 * for what flows over it; "Play a run" lights up each step of a run in order.
 */
type NodeId = 'people' | 'ci' | 'caddy' | 'web' | 'worker' | 'postgres' | 'livekit' | 'recordings' | 'platforms' | 'ai' | 'notify' | 'storage';
type N = { id: NodeId; x: number; y: number; w: number; h: number; title: string; sub: string; about: string; group: 'outside' | 'server' | 'services' };

const NODES: N[] = [
  { id: 'people', group: 'outside', x: 20, y: 70, w: 170, h: 70, title: 'Your team', sub: 'in the browser', about: 'Sign in, set up agents, suites and scoring sheets, start runs, listen live, talk to agents with Talk, and read reports.' },
  { id: 'ci', group: 'outside', x: 20, y: 250, w: 170, h: 70, title: 'CI and scripts', sub: 'REST API', about: 'Start runs and batches from your pipeline with an API key that has only the permissions you gave it, and gate releases on the score.' },
  { id: 'caddy', group: 'server', x: 250, y: 70, w: 500, h: 56, title: 'Caddy', sub: 'HTTPS, the only public entry', about: 'Terminates HTTPS with an automatic certificate, sends the app and API to the web app and LiveKit signalling (/rtc) to LiveKit, and allows the microphone for Talk.' },
  { id: 'web', group: 'server', x: 250, y: 180, w: 230, h: 70, title: 'Web app', sub: 'Next.js', about: 'The product and the REST API: sign-in, roles and permissions, settings, reports, case-marker webhooks from the tester, and recordings playback.' },
  { id: 'worker', group: 'server', x: 520, y: 180, w: 230, h: 70, title: 'Worker', sub: 'runs every call', about: 'Claims queued runs, opens both agents on their platforms, connects them like a phone line, records and measures each side as the other hears it, asks your LLM to judge, writes the summary and cost, fires schedules, notifications and retention.' },
  { id: 'postgres', group: 'server', x: 250, y: 330, w: 230, h: 70, title: 'Postgres', sub: 'all your data', about: 'Agents, suites, sheets, runs, turns, scores, users and roles, settings and the audit log. Platform and model keys are encrypted at rest.' },
  { id: 'livekit', group: 'server', x: 520, y: 330, w: 230, h: 70, title: 'LiveKit', sub: 'one room per run', about: 'Carries each call so you can listen in live, with each side on its own track, and hosts Talk sessions.' },
  { id: 'recordings', group: 'server', x: 385, y: 450, w: 230, h: 60, title: 'Recordings', sub: 'volume', about: 'A WAV file per side plus the stereo call, written as the call happens. Kept for as long as you set in Settings.' },
  { id: 'platforms', group: 'services', x: 810, y: 70, w: 170, h: 70, title: 'Voice platforms', sub: 'tester and your agent', about: 'Your agents stay where they are (Vapi, Bolna and more). VATS starts a session on each through its API; no phone calls or SIP.' },
  { id: 'ai', group: 'services', x: 810, y: 200, w: 170, h: 70, title: 'AI models', sub: 'your keys', about: 'The judge that scores each criterion against its rubric and writes the run summary, and optional speech-to-text. Anthropic, OpenAI, Azure or any OpenAI-compatible server.' },
  { id: 'notify', group: 'services', x: 810, y: 330, w: 170, h: 70, title: 'Notifications', sub: 'optional', about: 'Signed webhooks, Slack and email when runs finish or fail and when a regression opens.' },
  { id: 'storage', group: 'services', x: 810, y: 450, w: 170, h: 60, title: 'S3 storage', sub: 'optional', about: 'A copy of every recording in any S3-compatible bucket.' },
];

type E = { id: string; a: NodeId; b: NodeId; label: string };
const EDGES: E[] = [
  { id: 'people-caddy', a: 'people', b: 'caddy', label: 'HTTPS: the app' },
  { id: 'ci-caddy', a: 'ci', b: 'caddy', label: 'REST API with an API key' },
  { id: 'caddy-web', a: 'caddy', b: 'web', label: 'Pages, actions and API requests' },
  { id: 'caddy-livekit', a: 'caddy', b: 'livekit', label: 'LiveKit signalling (/rtc) for listening and Talk' },
  { id: 'people-livekit', a: 'people', b: 'livekit', label: 'Call audio direct over UDP: listen live and Talk' },
  { id: 'platforms-caddy', a: 'platforms', b: 'caddy', label: 'The tester’s start_case / end_case markers' },
  { id: 'web-postgres', a: 'web', b: 'postgres', label: 'Reads and writes everything you set up and see' },
  { id: 'worker-postgres', a: 'worker', b: 'postgres', label: 'Claims queued runs, writes turns, scores, summary and cost' },
  { id: 'worker-livekit', a: 'worker', b: 'livekit', label: 'Publishes each side into the room for listening' },
  { id: 'worker-platforms', a: 'worker', b: 'platforms', label: 'Starts both sessions; fetches transcripts and the cost afterwards' },
  { id: 'worker-ai', a: 'worker', b: 'ai', label: 'Judges each criterion, writes the summary, optional speech-to-text' },
  { id: 'worker-notify', a: 'worker', b: 'notify', label: 'Run finished or failed, regression opened' },
  { id: 'worker-recordings', a: 'worker', b: 'recordings', label: 'Writes each side’s audio as the call happens' },
  { id: 'web-recordings', a: 'web', b: 'recordings', label: 'Plays recordings in the report' },
  { id: 'worker-storage', a: 'worker', b: 'storage', label: 'Uploads a copy of the recordings' },
];

const STEPS: { title: string; text: string; edges: string[] }[] = [
  { title: 'You start a run', text: 'Pick a tester, your agent, a test suite and a scoring sheet, and press Run test (or call the API from CI). The run is saved with its inputs frozen.', edges: ['people-caddy', 'caddy-web', 'web-postgres'] },
  { title: 'The worker picks it up', text: 'When a LiveKit room is free and you are under your spending cap, the worker claims the run.', edges: ['worker-postgres'] },
  { title: 'A room opens', text: 'One fresh LiveKit room per run, for listening in, so runs never share anything and can go side by side.', edges: ['worker-livekit'] },
  { title: 'Both agents connect', text: 'The worker starts a session on each agent’s platform and connects the two, passing each side’s audio to the other at real-time speed. The tester is briefed with its test cases.', edges: ['worker-platforms', 'worker-livekit'] },
  { title: 'They talk, case by case', text: 'The tester works through the cases out loud and marks each one with start_case and end_case. Each side is recorded and measured as it speaks.', edges: ['platforms-caddy', 'caddy-web', 'web-postgres', 'worker-recordings'] },
  { title: 'Listen in, if you like', text: 'Join the room from your browser and hear both sides live, each with its own volume.', edges: ['people-caddy', 'caddy-livekit', 'people-livekit'] },
  { title: 'Scoring', text: 'Measured criteria come from the audio (latency, silences, talk-overs), with the platform’s own timing beside them. Your LLM judges the rest against each rubric, quotes evidence, and writes a summary of what went wrong, which side caused it, and what to improve.', edges: ['worker-ai', 'worker-platforms', 'worker-postgres'] },
  { title: 'Report and alerts', text: 'The report is ready with the recordings, transcript, scores and cost. Regressions open on their own, and webhooks, Slack or email tell you.', edges: ['worker-notify', 'worker-storage', 'web-recordings', 'people-caddy'] },
];

const byId = Object.fromEntries(NODES.map((n) => [n.id, n])) as Record<NodeId, N>;
const center = (n: N) => ({ x: n.x + n.w / 2, y: n.y + n.h / 2 });

export function SystemMap() {
  const [sel, setSel] = useState<NodeId | null>(null);
  const [hoverNode, setHoverNode] = useState<NodeId | null>(null);
  const [hoverEdge, setHoverEdge] = useState<string | null>(null);
  const [step, setStep] = useState<number | null>(null);
  const [playing, setPlaying] = useState(false);

  // Play: one step every 3.2 s, then stop on the last one.
  useEffect(() => {
    if (!playing) return;
    const t = setTimeout(() => { setStep((s) => { const n = (s ?? -1) + 1; if (n >= STEPS.length - 1) setPlaying(false); return Math.min(n, STEPS.length - 1); }); }, step === null ? 0 : 3200);
    return () => clearTimeout(t);
  }, [playing, step]);

  const focus = hoverNode ?? sel;
  const lit = useMemo(() => {
    if (step !== null) return new Set(STEPS[step].edges);
    if (hoverEdge) return new Set([hoverEdge]);
    if (focus) return new Set(EDGES.filter((e) => e.a === focus || e.b === focus).map((e) => e.id));
    return null;
  }, [step, hoverEdge, focus]);
  const litNodes = useMemo(() => {
    if (!lit) return null;
    const s = new Set<NodeId>(); for (const e of EDGES) if (lit.has(e.id)) { s.add(e.a); s.add(e.b); }
    if (focus && step === null) s.add(focus);
    return s;
  }, [lit, focus, step]);

  const pick = (id: NodeId) => { setStep(null); setPlaying(false); setSel((s) => (s === id ? null : id)); };
  const node = focus ? byId[focus] : null;
  const edge = hoverEdge ? EDGES.find((e) => e.id === hoverEdge) : null;

  return (
    <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_340px]">
      <div className="min-w-0 overflow-x-auto rounded-[10px] border bg-background">
        <style>{`@keyframes vats-flow{to{stroke-dashoffset:-24}} .vats-flow{animation:vats-flow .9s linear infinite} @media (prefers-reduced-motion: reduce){.vats-flow{animation:none}}`}</style>
        <svg viewBox="0 0 1000 540" className="min-w-[760px]" role="group" aria-label="VATS system map. Select a part to see what it does and what it connects to.">
          {/* zones */}
          <text x="20" y="40" className="fill-muted-foreground text-[13px]">Outside</text>
          <rect x="230" y="20" width="540" height="510" rx="14" className="fill-primary/[0.04] stroke-primary/40" strokeDasharray="6 6" />
          <text x="250" y="48" className="fill-primary text-[13px] font-medium">Your server · docker compose</text>
          <text x="810" y="40" className="fill-muted-foreground text-[13px]">Services you connect</text>

          {/* connections */}
          {EDGES.map((e) => {
            const a = center(byId[e.a]), b = center(byId[e.b]);
            const on = lit?.has(e.id), dim = lit && !on;
            return (
              <g key={e.id} onMouseEnter={() => setHoverEdge(e.id)} onMouseLeave={() => setHoverEdge(null)}>
                <line x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke="transparent" strokeWidth={14} />
                <line x1={a.x} y1={a.y} x2={b.x} y2={b.y} className={cn('transition-all', on ? 'stroke-primary vats-flow' : 'stroke-border', dim && 'opacity-30')} strokeWidth={on ? 2.5 : 1.5} strokeDasharray={on ? '8 4' : undefined} />
              </g>
            );
          })}

          {/* parts */}
          {NODES.map((n) => {
            const on = litNodes?.has(n.id), dim = litNodes && !on, chosen = focus === n.id && step === null;
            return (
              <g key={n.id} tabIndex={0} role="button" aria-pressed={sel === n.id} aria-label={`${n.title}: ${n.about}`}
                className="cursor-pointer outline-none [&:focus-visible>rect]:stroke-primary [&:focus-visible>rect]:stroke-[3]"
                onClick={() => pick(n.id)} onKeyDown={(ev) => { if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); pick(n.id); } }}
                onMouseEnter={() => setHoverNode(n.id)} onMouseLeave={() => setHoverNode(null)}>
                <rect x={n.x} y={n.y} width={n.w} height={n.h} rx="10"
                  className={cn('transition-all', chosen ? 'fill-primary stroke-primary' : on ? 'fill-background stroke-primary' : 'fill-background stroke-border', dim && 'opacity-40')} strokeWidth={on || chosen ? 2 : 1} />
                <text x={n.x + 16} y={n.y + (n.h > 60 ? 30 : 26)} className={cn('pointer-events-none text-[16px] font-medium', chosen ? 'fill-primary-foreground' : 'fill-foreground', dim && 'opacity-40')}>{n.title}</text>
                <text x={n.x + 16} y={n.y + (n.h > 60 ? 52 : 44)} className={cn('pointer-events-none text-[12px]', chosen ? 'fill-primary-foreground/80' : 'fill-muted-foreground', dim && 'opacity-40')}>{n.sub}</text>
              </g>
            );
          })}
        </svg>
      </div>

      {/* what you're looking at */}
      <div className="grid content-start gap-4">
        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={() => { setSel(null); if (step === STEPS.length - 1 && !playing) setStep(null); setPlaying((p) => !p); }}
            className="inline-flex h-10 items-center gap-2 rounded-[10px] bg-primary px-4 text-sm text-primary-foreground hover:bg-primary/90">
            {playing ? <><Pause className="size-4" aria-hidden /> Pause</> : <><Play className="size-4" aria-hidden /> {step === null ? 'Play a run' : 'Continue'}</>}
          </button>
          <button type="button" aria-label="Previous step" disabled={step === null || step === 0} onClick={() => { setPlaying(false); setStep((s) => Math.max(0, (s ?? 0) - 1)); }} className="grid size-10 place-items-center rounded-[10px] border disabled:opacity-40 hover:bg-muted"><ChevronLeft className="size-4" /></button>
          <button type="button" aria-label="Next step" disabled={step === STEPS.length - 1} onClick={() => { setPlaying(false); setSel(null); setStep((s) => Math.min(STEPS.length - 1, (s ?? -1) + 1)); }} className="grid size-10 place-items-center rounded-[10px] border disabled:opacity-40 hover:bg-muted"><ChevronRight className="size-4" /></button>
          {(step !== null || sel) && <button type="button" onClick={() => { setPlaying(false); setStep(null); setSel(null); }} className="inline-flex h-10 items-center gap-2 rounded-[10px] px-3 text-sm text-muted-foreground hover:bg-muted"><RotateCcw className="size-4" aria-hidden /> Reset</button>}
        </div>

        <div className="min-h-56 rounded-[10px] border p-5" aria-live="polite">
          {step !== null ? (
            <>
              <p className="text-xs text-muted-foreground">Step {step + 1} of {STEPS.length}</p>
              <p className="mt-1 text-xl">{STEPS[step].title}</p>
              <p className="mt-3 text-sm text-muted-foreground">{STEPS[step].text}</p>
              <div className="mt-4 flex gap-1" aria-hidden>{STEPS.map((_, i) => <span key={i} className={cn('h-1 flex-1 rounded-full', i <= step ? 'bg-primary' : 'bg-muted')} />)}</div>
            </>
          ) : edge ? (
            <>
              <p className="text-xs text-muted-foreground">Connection</p>
              <p className="mt-1 text-xl">{byId[edge.a].title} ↔ {byId[edge.b].title}</p>
              <p className="mt-3 text-sm text-muted-foreground">{edge.label}</p>
            </>
          ) : node ? (
            <>
              <p className="text-xs text-muted-foreground">{node.group === 'server' ? 'On your server' : node.group === 'outside' ? 'Uses VATS' : 'Connected service'}</p>
              <p className="mt-1 text-xl">{node.title}</p>
              <p className="mt-3 text-sm text-muted-foreground">{node.about}</p>
              <ul className="mt-4 grid gap-1.5 text-sm">
                {EDGES.filter((e) => e.a === node.id || e.b === node.id).map((e) => (
                  <li key={e.id} className="border-l-2 border-primary pl-3"><span className="font-medium">{byId[e.a === node.id ? e.b : e.a].title}</span><span className="text-muted-foreground">: {e.label}</span></li>
                ))}
              </ul>
            </>
          ) : (
            <>
              <p className="text-xl">The whole system</p>
              <p className="mt-3 text-sm text-muted-foreground">Everything inside the dashed box runs on your server from one Docker Compose file. Select any part to see what it does and what it talks to, hover a line to see what flows over it, or press <span className="font-medium text-foreground">Play a run</span> to follow a test from start to report.</p>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
