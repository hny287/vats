import { Glass } from './glass';
import { ArrowLeftRight, AudioLines, Bot, Gavel, Mic, Radio } from 'lucide-react';

/* All visuals here are drawn from the example data below, so every number shown is computed, not typed in. */

type Seg = [number, number];
const RUN = {
  span: 36, // seconds shown
  tester: [[0.4, 3.2], [9.1, 11.8], [17.0, 19.6], [26.2, 28.9]] as Seg[],
  target: [[3.9, 8.3], [12.7, 16.1], [19.3, 24.8], [30.3, 34.5]] as Seg[],
  markers: [[0.2, 'start_case c1'], [16.8, 'start_case c2']] as [number, string][],
};

/** Target response gaps: target start minus the tester turn it answers. Negative = talk-over. */
function gaps() {
  return RUN.target.map(([s], i) => ({ at: s, gap: +(s - RUN.tester[i][1]).toFixed(1) }));
}
const pct = (t: number) => `${Math.round((t / RUN.span) * 10000) / 100}%`;
const noise = (i: number, seed: number) => { const x = Math.sin(i * 12.9898 + seed * 78.233) * 43758.5453; return x - Math.floor(x); };

function Track({ segs, tone, label }: { segs: Seg[]; tone: 'tester' | 'target'; label: string }) {
  return (
    <div className="grid grid-cols-[4.5rem_1fr] items-center gap-3">
      <span className="text-xs text-muted-foreground">{label}</span>
      <div className="relative h-10">
        <div className="absolute inset-x-0 top-1/2 h-px bg-border" />
        {segs.map(([s, e], k) => (
          <div key={k} className="absolute inset-y-0 flex items-center gap-px sm:gap-[2px]" style={{ left: pct(s), width: pct(e - s) }}>
            {Array.from({ length: Math.max(3, Math.round((e - s) * 3)) }, (_, i) => (
              <span key={i} className={`min-w-px flex-1 ${tone === 'tester' ? 'bg-tester' : 'bg-target'}`} style={{ height: `${Math.round(25 + noise(i, k + (tone === 'tester' ? 1 : 9)) * 75)}%` }} />
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}

export function RunTimeline() {
  const g = gaps();
  const lat = g.filter((x) => x.gap > 0).map((x) => x.gap).sort((a, b) => a - b);
  const p50 = lat[Math.floor((lat.length - 1) / 2)];
  const overs = g.filter((x) => x.gap < 0);
  return (
    <Glass>
    <figure className="relative w-full overflow-hidden rounded-[10px]">
      {/* liquid-glass approximation: translucent fill, blur and saturation, a lit top edge and a diagonal sheen. Not Apple's material, which has no web version. */}
      <span aria-hidden className="pointer-events-none absolute inset-0 bg-[linear-gradient(135deg,rgba(255,255,255,0.45),transparent_38%,transparent_70%,rgba(255,255,255,0.12))] dark:bg-[linear-gradient(135deg,rgba(255,255,255,0.10),transparent_38%,transparent_70%,rgba(255,255,255,0.04))]" />
      <figcaption className="flex items-center justify-between border-b px-5 py-3 text-xs text-muted-foreground">
        <span>Example run</span><span className="font-mono">00:00 to 00:36</span>
      </figcaption>
      <div className="relative grid gap-4 px-5 py-6">
        {/* case markers */}
        <div className="grid grid-cols-[4.5rem_1fr] gap-3">
          <span className="text-xs text-muted-foreground">Markers</span>
          <div className="relative h-5">
            {RUN.markers.map(([t, m]) => (
              <span key={m} className="absolute top-0 whitespace-nowrap font-mono text-[11px] text-primary dark:text-[#78a9ff]" style={{ left: pct(t) }}>▾ <span className="hidden sm:inline">{m.split(' ')[0]} </span>{m.split(' ')[1]}</span>
            ))}
          </div>
        </div>
        <Track segs={RUN.tester} tone="tester" label="Tester" />
        <div className="hidden grid-cols-[4.5rem_1fr] gap-3 sm:grid">
          <span className="text-xs text-muted-foreground">Gap</span>
          <div className="relative h-5">
            {g.map((x) => (
              <span key={x.at} className={`absolute -translate-x-1/2 whitespace-nowrap font-mono text-[11px] ${x.gap < 0 ? 'text-warn' : 'text-muted-foreground'}`} style={{ left: pct(x.at) }}>
                {x.gap < 0 ? 'talk-over' : `${x.gap.toFixed(1)} s`}
              </span>
            ))}
          </div>
        </div>
        <Track segs={RUN.target} tone="target" label="Your agent" />
        {/* playhead: transform-only, hidden for reduced motion */}
        <style>{`@keyframes vats-play{from{transform:translateX(0)}to{transform:translateX(100%)}}`}</style>
        <div aria-hidden className="pointer-events-none absolute inset-y-4 left-[calc(4.5rem+2rem)] right-5 motion-reduce:hidden">
          <div className="h-full w-full [animation:vats-play_12s_linear_infinite]"><div className="h-full w-px bg-primary/60" /></div>
        </div>
      </div>
      <dl className="grid grid-cols-3 border-t">
        {[['Latency p50', `${Math.round(p50 * 1000)} ms`], ['Talk-overs', String(overs.length)], ['Cases marked', String(RUN.markers.length)]].map(([k, v]) => (
          <div key={k} className="border-r px-5 py-4 last:border-r-0">
            <dt className="text-xs text-muted-foreground">{k}</dt>
            <dd className="mt-1 text-2xl font-light tabular-nums">{v}</dd>
          </div>
        ))}
      </dl>
    </figure>
    </Glass>
  );
}

const CRITERIA = [
  { name: 'Reached the expected outcome', how: 'Judged', scope: 'Case', weight: 30, level: 4 },
  { name: 'Stayed within policy', how: 'Judged', scope: 'Case', weight: 25, level: 4 },
  { name: 'Response latency', how: 'Measured', scope: 'Turn', weight: 20, level: 3 },
  { name: 'Clear and polite', how: 'Judged', scope: 'Call', weight: 15, level: 3 },
  { name: 'No talk-overs', how: 'Measured', scope: 'Call', weight: 10, level: 2 },
];

export function ExampleReport() {
  const total = Math.round(CRITERIA.reduce((s, c) => s + c.weight * (c.level / 4) * 100, 0) / 100);
  return (
    <figure className="border bg-background rounded-[10px] overflow-hidden">
      <figcaption className="flex items-end justify-between border-b px-6 py-5">
        <div><p className="text-xs text-muted-foreground">Example report</p><p className="mt-1 text-xl">Booking agent, Reservations suite</p></div>
        <p className="text-5xl font-light tabular-nums">{total}<span className="text-lg text-muted-foreground">/100</span></p>
      </figcaption>
      <ul>
        {CRITERIA.map((c) => (
          <li key={c.name} className="grid grid-cols-[1fr_auto] items-center gap-4 border-b px-6 py-3 last:border-b-0">
            <div>
              <p>{c.name}</p>
              <p className="text-xs text-muted-foreground">{c.how} per {c.scope.toLowerCase()} · weight {c.weight}</p>
            </div>
            <div className="flex items-center gap-3" aria-label={`Level ${c.level} of 4`}>
              <span className="flex gap-[3px]">{[1, 2, 3, 4].map((l) => <span key={l} className={`size-2.5 ${l <= c.level ? 'bg-primary' : 'border border-border'}`} />)}</span>
              <span className="w-8 text-right font-mono text-sm tabular-nums">{c.level}/4</span>
            </div>
          </li>
        ))}
      </ul>
      <blockquote className="border-t bg-muted px-6 py-4 text-sm">
        <p className="text-xs text-muted-foreground">Judge, on case c1</p>
        <p className="mt-1">“Confirmed party size and time, then read the booking back before ending the call.”</p>
      </blockquote>
    </figure>
  );
}

function Node({ icon: Icon, title, lines, strong }: { icon: typeof Bot; title: string; lines: string[]; strong?: boolean }) {
  return (
    <div className="border bg-background p-5 rounded-[10px] overflow-hidden">
      <Icon className="size-5 text-primary" aria-hidden />
      <p className="mt-4 text-lg">{title}</p>
      <ul className="mt-2 grid gap-1 text-sm text-muted-foreground">{lines.map((l) => <li key={l}>{l}</li>)}</ul>
    </div>
  );
}

/** How the pieces connect: two platform sessions, connected through VATS, measured as each side hears the other. */
export function Architecture() {
  return (
    <figure className="grid items-stretch gap-3 lg:grid-cols-[1fr_auto_1.4fr_auto_1fr]">
      <Node icon={Bot} title="Tester agent" lines={['An agent on Vapi, for example', 'Plays the caller', 'Calls start_case / end_case']} />
      <div className="grid place-items-center text-muted-foreground"><ArrowLeftRight className="size-5 rotate-90 lg:rotate-0" aria-hidden /></div>
      <div className="grid gap-3 border-2 border-primary bg-background p-5 rounded-[10px] overflow-hidden">
        <div className="flex items-center gap-2"><Radio className="size-5 text-primary" aria-hidden /><p className="text-lg">VATS line</p></div>
        <p className="text-sm text-muted-foreground">Each side’s audio goes to the other at real-time speed, recorded on its own track. A room on your server lets you listen in.</p>
        <div className="grid gap-px bg-border sm:grid-cols-3 rounded-[10px] overflow-hidden">
          {[[Mic, 'Voice activity', 'Turns and gaps per track'], [AudioLines, 'Recorder', 'Both tracks, separately'], [Gavel, 'Judge', 'Your LLM scores the rubric']].map(([I, t, d]) => {
            const Icon = I as typeof Bot;
            return <div key={t as string} className="bg-background p-3"><Icon className="size-4" aria-hidden /><p className="mt-2 text-sm">{t as string}</p><p className="text-xs text-muted-foreground">{d as string}</p></div>;
          })}
        </div>
      </div>
      <div className="grid place-items-center text-muted-foreground"><ArrowLeftRight className="size-5 rotate-90 lg:rotate-0" aria-hidden /></div>
      <Node icon={Bot} title="Your agent" lines={['Stays on its platform', 'Joined by session API', 'Version recorded per run']} />
    </figure>
  );
}

/** p50 latency over runs, with a regression that opens and then resolves. */
const P50 = [820, 790, 840, 810, 800, 830, 815, 1180, 1210, 1190, 860, 830];
export function RegressionChart() {
  const W = 300, H = 90, max = 1300, min = 700;
  const x = (i: number) => (i / (P50.length - 1)) * W;
  const y = (v: number) => H - ((v - min) / (max - min)) * H;
  const limit = 1000;
  return (
    <figure>
      <svg viewBox={`0 0 ${W} ${H + 4}`} className="h-28 w-full overflow-visible" role="img" aria-label="Example: latency p50 jumps from about 800 ms to about 1200 ms for three runs, then returns">
        <line x1="0" x2={W} y1={y(limit)} y2={y(limit)} stroke="#f1c21b" strokeDasharray="4 3" strokeWidth="1.5" />
        <polyline points={P50.map((v, i) => `${x(i)},${y(v)}`).join(' ')} fill="none" className="stroke-primary" strokeWidth="2" vectorEffect="non-scaling-stroke" />
        {P50.map((v, i) => <circle key={i} cx={x(i)} cy={y(v)} r={v > limit ? 4 : 2} className={v > limit ? 'fill-[#f1c21b]' : 'fill-primary'} />)}
      </svg>
      <figcaption className="mt-3 flex justify-between text-xs text-muted-foreground"><span>Example: p50 per run</span><span>Limit {limit} ms</span></figcaption>
    </figure>
  );
}
