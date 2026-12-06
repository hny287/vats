import Link from 'next/link';
import { ArrowRight, Check, Minus } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Code } from '@/components/site/shell';
import { AsciiBg } from '@/components/site/ascii-bg';
import { Architecture, ExampleReport, RegressionChart, RunTimeline } from '@/components/site/visuals';

export const metadata = { title: 'VATS: Voice Agent Test Simulator' };

const facts = [
  ['7', 'platform connectors, from Vapi and Bolna to custom WebSockets'],
  ['0', 'phone numbers, SIP trunks or call charges'],
  ['1', 'call carries a whole test suite, case by case'],
  ['100', 'point score, weighted from rubrics you write'],
];

const compare = [
  ['Reads a transcript after the call', 'Listens to both audio tracks while the call runs'],
  ['Latency is invisible', 'Every turn gap measured, with p50 and p90 per run'],
  ['Can’t tell when both sides talk at once', 'Talk-overs caught by voice activity on each track'],
  ['Misses dead air', 'Silences flagged, with who left them'],
  ['Replays a fixed script', 'A tester agent reacts, interrupts and pushes back'],
];

const steps = [
  ['Connect', 'Add a platform key. VATS lists the agents already on that account.'],
  ['Brief', 'Pick a tester, a suite and a scoring sheet. The tester gets every case at call time.'],
  ['Converse', 'Both agents meet in a fresh room and talk. You can listen in live.'],
  ['Score', 'Measured criteria come from the audio, judged ones from your LLM. One report per run.'],
];

const platforms = [['Vapi', 'Web session'], ['Bolna', 'WebSocket'], ['ElevenLabs Agents', 'WebSocket'], ['Telnyx', 'WebSocket'], ['Retell', 'WebRTC'], ['LiveKit Agents', 'Joins the room'], ['Custom WebSocket', 'Your own agent']];

export default function Home() {
  return (
    <>
      {/* hero: one screen tall, follows the theme. Headline and pitch on top, the example run full width below, ASCII glow rising behind it */}
      <div className="relative isolate flex min-h-[max(800px,80dvh)] flex-col justify-center overflow-hidden">
        <AsciiBg variant="hero" className="top-[-60%]" />
        <section className="mx-auto grid w-full max-w-7xl gap-12 px-6 py-14 lg:py-16">
          <div className="grid items-end gap-8 lg:grid-cols-[1.9fr_1fr] lg:gap-12">
            <div>
              <p className="text-sm text-primary dark:text-[#78a9ff]">Voice Agent Test Simulator</p>
              <h1 className="mt-4 text-5xl font-light leading-[1.05] md:text-6xl lg:text-7xl">Let a voice agent test your voice agent.</h1>
            </div>
            <div>
              <p className="max-w-[30rem] text-lg text-muted-foreground">A tester agent calls yours, works through your test cases out loud, and VATS scores every turn.</p>
              <div className="mt-8 flex flex-wrap gap-3">
                <Button asChild><Link href="/login">Sign in <ArrowRight data-icon="inline-end" /></Link></Button>
                <Button asChild variant="outline" className="dark:border-white dark:bg-transparent dark:text-white dark:hover:bg-white dark:hover:text-[#0b0d12]"><Link href="/product">How it works</Link></Button>
              </div>
            </div>
          </div>
          <RunTimeline />
        </section>
      </div>

      {/* real numbers about the product */}
      <section className="border-b">
        <dl className="mx-auto grid max-w-7xl grid-cols-2 lg:grid-cols-4">
          {facts.map(([n, d]) => (
            <div key={n} className="border-border px-6 py-10 odd:border-r [&:nth-child(-n+2)]:border-b lg:border-r lg:last:border-r-0 lg:[&:nth-child(-n+2)]:border-b-0">
              <dt className="text-5xl font-light tabular-nums">{n}</dt>
              <dd className="mt-3 max-w-[16rem] text-sm text-muted-foreground">{d}</dd>
            </div>
          ))}
        </dl>
      </section>

      {/* before / after */}
      <section className="mx-auto max-w-7xl px-6 py-24">
        <h2 className="max-w-3xl text-3xl font-light md:text-4xl">Text evals can’t hear what breaks a voice call.</h2>
        <p className="mt-4 max-w-[60ch] text-muted-foreground">Most failures in voice happen between the words: slow answers, interruptions, silence. VATS sits in the audio path, so it hears them.</p>
        <div className="mt-12 grid border md:grid-cols-2 rounded-[10px] overflow-hidden">
          <div>
            <p className="border-b px-6 py-4 text-sm text-muted-foreground">Transcript replay</p>
            <ul>{compare.map(([a]) => <li key={a} className="flex gap-3 px-6 py-4 text-muted-foreground"><Minus className="mt-1 size-4 shrink-0" aria-hidden />{a}</li>)}</ul>
          </div>
          <div className="border-t md:border-l md:border-t-0">
            <p className="border-b px-6 py-4 text-sm text-primary">VATS</p>
            <ul>{compare.map(([, b]) => <li key={b} className="flex gap-3 px-6 py-4"><Check className="mt-1 size-4 shrink-0 text-primary" aria-hidden />{b}</li>)}</ul>
          </div>
        </div>
      </section>

      {/* how it works: diagram + verbs */}
      <section className="border-t">
        <div className="mx-auto max-w-7xl px-6 py-24">
          <h2 className="text-3xl font-light md:text-4xl">Two agents, one room, one score.</h2>
          <p className="mt-4 max-w-[60ch] text-muted-foreground">Your agents never move. VATS opens a session on each platform and brings both into a room it controls.</p>
          <div className="mt-12"><Architecture /></div>
          <ol className="mt-12 grid gap-10 md:grid-cols-2 lg:grid-cols-4">
            {steps.map(([t, d]) => (
              <li key={t} className="border-t-2 border-foreground pt-4">
                <h3 className="text-xl">{t}</h3>
                <p className="mt-2 text-sm text-muted-foreground">{d}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      {/* scoring */}
      <section className="border-t">
        <div className="mx-auto grid max-w-7xl items-center gap-12 px-6 py-24 lg:grid-cols-[1fr_1.2fr]">
          <div>
            <h2 className="text-3xl font-light md:text-4xl">A score you can argue with.</h2>
            <p className="mt-4 max-w-[52ch] text-muted-foreground">Every criterion has a rubric and a weight, including the measured ones. The judge writes down why it picked each level, and a person can override it with a note.</p>
            <ul className="mt-8 grid gap-3 text-sm">
              {['Scope each criterion per turn, per case or per call', 'Latency bands map to levels like any other rubric', 'Low-confidence calls go to a review queue'].map((t) => <li key={t} className="flex gap-3"><Check className="mt-0.5 size-4 shrink-0 text-primary" aria-hidden />{t}</li>)}
            </ul>
            <Link href="/product#scoring" className="mt-8 inline-flex items-center gap-2 text-primary hover:underline">How scoring works <ArrowRight className="size-4" /></Link>
          </div>
          <ExampleReport />
        </div>
      </section>

      {/* capabilities bento: 5 items, 5 cells */}
      <section className="border-t">
        <div className="mx-auto max-w-7xl px-6 py-24">
          <h2 className="text-3xl font-light md:text-4xl">Built for the week after launch.</h2>
          <div className="mt-12 grid gap-px border bg-border md:grid-cols-6 rounded-[10px] overflow-hidden">
            <div className="bg-background p-8 md:col-span-4 md:row-span-2">
              <h3 className="text-2xl font-light">Regressions open and close themselves</h3>
              <p className="mt-3 max-w-[48ch] text-sm text-muted-foreground">Set rules for score drops, latency rises, talk-overs or failing categories. An alert opens once, counts repeats, and resolves when the agent recovers.</p>
              <div className="mt-10"><RegressionChart /></div>
            </div>
            <div className="bg-primary p-8 text-white md:col-span-2">
              <h3 className="text-xl">Listen live</h3>
              <p className="mt-3 text-sm text-white/85">Join any running room, listen-only. Stop a run and VATS scores what it has.</p>
            </div>
            <div className="bg-background p-8 md:col-span-2">
              <h3 className="text-xl">Compare versions</h3>
              <p className="mt-3 text-sm text-muted-foreground">Every run records the agent version, so two prompts or two models line up side by side.</p>
            </div>
            <div className="bg-background p-8 md:col-span-3">
              <h3 className="text-xl">Runs in parallel</h3>
              <p className="mt-3 text-sm text-muted-foreground">Each run gets its own room and sessions. Batches fan one suite out across agents or repeats.</p>
            </div>
            <div className="bg-[#0b0d12] p-8 text-white md:col-span-3 dark:bg-[#161a26]">
              <h3 className="text-xl">Your models, your keys</h3>
              <p className="mt-3 text-sm text-white/70">Judge with Anthropic, OpenAI, Azure OpenAI or any OpenAI-compatible server. Keys are encrypted at rest.</p>
            </div>
          </div>
        </div>
      </section>

      {/* CI */}
      <section className="border-t">
        <div className="mx-auto max-w-7xl px-6 py-24">
          <h2 className="text-3xl font-light md:text-4xl">Gate the release on the score.</h2>
          <p className="mt-4 max-w-[60ch] text-muted-foreground">One request starts a run and waits for the result. Fail the build when the score drops.</p>
          <div className="mt-10">
            <Code>{`SCORE=$(curl -s -X POST https://<your-vats>/api/v1/runs \\
  -H "Authorization: Bearer $VATS_KEY" -H "Content-Type: application/json" \\
  -d '{"tester":"Impatient caller","target":"Booking agent","suite":"Reservations","sheet":"Default","wait":true}' \\
  | jq .score)

[ "$SCORE" -ge 80 ] || { echo "Voice score $SCORE is under 80"; exit 1; }`}</Code>
          </div>
          <Link href="/docs/api" className="mt-6 inline-flex items-center gap-2 text-primary hover:underline">API reference <ArrowRight className="size-4" /></Link>
        </div>
      </section>

      {/* platforms */}
      <section className="border-t">
        <div className="mx-auto max-w-7xl px-6 py-24">
          <h2 className="text-3xl font-light md:text-4xl">Works where your agents already run.</h2>
          <ul className="mt-12 grid grid-cols-2 gap-px border bg-border sm:grid-cols-3 lg:grid-cols-7 rounded-[10px] overflow-hidden">
            {platforms.map(([p, how]) => (
              <li key={p} className="bg-background p-5 last:col-span-2 sm:last:col-span-3 lg:last:col-span-1">
                <p>{p}</p>
                <p className="mt-6 text-xs text-muted-foreground">{how}</p>
              </li>
            ))}
          </ul>
          <Link href="/integrations" className="mt-6 inline-flex items-center gap-2 text-primary hover:underline">All integrations <ArrowRight className="size-4" /></Link>
        </div>
      </section>
    </>
  );
}
