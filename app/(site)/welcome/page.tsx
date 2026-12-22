import { pageMeta, SITE_DESCRIPTION, SITE_NAME, SITE_TAGLINE, siteUrl } from '@/lib/seo';
import { VERSION } from '@/lib/version';
import Link from 'next/link';
import { ArrowRight, Check, Minus, Sparkles } from 'lucide-react';
import { INSTALL_PROMPT } from '@/lib/install-prompt';
import { Button } from '@/components/ui/button';
import { Code } from '@/components/site/shell';
import { AsciiBg } from '@/components/site/ascii-bg';
import { ExampleReport, RegressionChart, RunTimeline } from '@/components/site/visuals';
import { SystemMap } from '@/components/site/system-map';
import { ProductDemo } from '@/components/site/demo';
import { DataBoundary } from '@/components/site/data-boundary';
import { TesterCard } from '@/components/site/tester-card';
import { CopyUrl } from '@/components/site/copy-url';
import { PixelBg } from '@/components/site/pixel-bg';
import { Glass } from '@/components/site/glass';
import { BRANDS, LogoTile, Mark, siGithub } from '@/components/site/logos';
import { PLANNED_PLATFORMS, PLATFORMS, STATUS_LABEL, type PlatformStatus } from '@/lib/mock';

export const metadata = pageMeta('/');

const facts = [
  [String(PLATFORMS.filter((p) => p.status === 'available').length), 'connectors ready today (Vapi and custom WebSocket), with Bolna in beta and more in development'],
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
  ['Brief', 'Create a tester character on your own platform account, or describe the caller and let AI draft it. Pick it with a suite and a scoring sheet. The tester gets every case at call time and never says it’s a test.'],
  ['Converse', 'VATS connects the two agents like a phone line and they talk. You can listen in live.'],
  ['Score', 'Measured criteria come from the audio, judged ones from your LLM. One report per run, with a summary of what to improve.'],
];

// From the platform list itself (lib/mock.ts), so the status here matches the app.
const ORDER: PlatformStatus[] = ['available', 'beta', 'in-development'];
const platforms = PLATFORMS.filter((p) => p.status !== 'coming-soon').sort((a, b) => ORDER.indexOf(a.status) - ORDER.indexOf(b.status));
const comingSoon = [...PLATFORMS.filter((p) => p.status === 'coming-soon'), ...PLANNED_PLATFORMS].map((p) => p.label).join(', ');

const GITHUB = 'https://github.com/hny287/vats';
const INSTALL: [string, string, string][] = [
  ['Get the code', 'Clone VATS into a new folder.', `git clone ${GITHUB}.git\ncd vats`],
  ['Configure', 'Copy the example settings, then set your domain, three random secrets and your server’s public IP.', `cp docker/.env.example docker/.env\nopenssl rand -hex 32   # run once per secret`],
  ['Start', 'Build and start everything. Open https://your-domain and create your account.', 'docker compose -f docker/compose.yml --env-file docker/.env up -d --build'],
];

export default function Home() {
  // Structured data for search engines: what VATS is. URLs are relative to this install.
  const ld = { '@context': 'https://schema.org', '@type': 'SoftwareApplication', name: SITE_NAME, alternateName: SITE_TAGLINE, description: SITE_DESCRIPTION,
    applicationCategory: 'DeveloperApplication', operatingSystem: 'Linux, macOS, Windows (Docker)', softwareVersion: VERSION, license: 'https://www.gnu.org/licenses/gpl-3.0.html',
    codeRepository: GITHUB, offers: { '@type': 'Offer', price: '0', priceCurrency: 'USD' }, ...(siteUrl() && { url: siteUrl() }) };
  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(ld).replace(/</g, '\\u003c') }} />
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
                <Button asChild><Link href="/get-started">Get started <ArrowRight data-icon="inline-end" /></Link></Button>
                <Button asChild variant="outline" className="dark:border-white dark:bg-transparent dark:text-white dark:hover:bg-white dark:hover:text-[#0b0d12]"><a href="#tour">Take the tour</a></Button>
              </div>
            </div>
          </div>
          <RunTimeline />
        </section>
      </div>

      {/* second fold: the click-through product tour */}
      <section id="tour" className="scroll-mt-16 border-t bg-muted/20">
        <div className="mx-auto max-w-7xl px-6 py-24">
          <div className="grid items-end gap-6 lg:grid-cols-[1.3fr_1fr]">
            <div>
              <p className="text-sm text-primary dark:text-[#78a9ff]">Interactive tour</p>
              <h2 className="mt-3 text-3xl font-light md:text-5xl">Test an agent in two minutes, right here.</h2>
            </div>
            <p className="max-w-[34rem] text-muted-foreground">Click through VATS the way you&apos;d use it: connect a platform, pick a caller, choose the cases, set what good means, run the call and read the evidence. Your choices carry through to the score.</p>
          </div>
          <ul className="mt-8 flex flex-wrap gap-2 text-xs text-muted-foreground">
            {['Pick one of 3 callers', 'Switch cases on and off', 'Re-weight the scoring sheet', 'Pause or listen in on the call', 'Override the judge', 'Set a CI threshold'].map((t) => <li key={t} className="flex items-center gap-1.5 rounded-full border bg-background px-3 py-1.5"><Check className="size-3.5 text-primary" aria-hidden />{t}</li>)}
          </ul>
          <div className="mt-12"><ProductDemo /></div>
          <p className="mt-8 text-center text-xs text-muted-foreground">A guided tour with example data. No account, no sign-up, nothing sent anywhere.</p>
        </div>
      </section>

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

      {/* get started: the whole install, here */}
      <section id="get-started" className="relative isolate overflow-hidden border-t">
        <PixelBg />
        <div className="mx-auto grid max-w-7xl items-start gap-8 px-6 py-24 lg:grid-cols-[1fr_1.4fr]">
          {/* Text sits on liquid-glass panels; the pixel field shows around and through them. */}
          <Glass className="p-8">
            <h2 className="text-3xl font-light md:text-4xl">Running in ten minutes.</h2>
            <p className="mt-4 max-w-[52ch] text-muted-foreground">Open source and self-hosted. One Docker Compose file starts Postgres, the web app, the worker, LiveKit and HTTPS on your own server.</p>
            <div className="mt-8"><CopyUrl url={GITHUB} /></div>
            <div className="mt-6 flex flex-wrap gap-3">
              <Button asChild><Link href="/get-started">Full install guide <ArrowRight data-icon="inline-end" /></Link></Button>
              <Button asChild variant="outline"><a href={GITHUB} target="_blank" rel="noopener noreferrer"><Mark icon={siGithub} className="size-4" /> GitHub</a></Button>
            </div>
            <div className="mt-8 grid gap-3 border-t pt-6">
              <p className="flex items-center gap-2 font-medium"><Sparkles className="size-4 text-primary" aria-hidden /> Or let your AI agent install it</p>
              <p className="text-sm text-muted-foreground">Paste this into Claude Code, Cursor, Codex or any coding agent that can run commands on your server. It asks you for your domain and IP, and never prints your secrets.</p>
              <div className="max-h-56 overflow-y-auto rounded-[10px]"><Code>{INSTALL_PROMPT}</Code></div>
            </div>
          </Glass>
          <ol className="grid gap-4">
            {INSTALL.map(([t, d, cmd], k) => (
              <li key={t}><Glass className="grid gap-3 p-5 md:grid-cols-[2.5rem_minmax(0,1fr)]">
                <span className="grid size-9 place-items-center rounded-full bg-primary text-sm text-primary-foreground">{k + 1}</span>
                <div className="grid min-w-0 gap-2">
                  <h3 className="text-lg">{t}</h3>
                  <p className="text-sm text-muted-foreground">{d}</p>
                  <Code>{cmd}</Code>
                </div>
              </Glass></li>
            ))}
          </ol>
        </div>
      </section>

      {/* how it works: diagram + verbs */}
      <section className="border-t">
        <div className="mx-auto max-w-7xl px-6 py-24">
          <h2 className="text-3xl font-light md:text-4xl">Two agents, one line, one score.</h2>
          <p className="mt-4 max-w-[60ch] text-muted-foreground">Your agents never move. VATS opens a session on each platform and connects the two itself, so it hears every word each one sends. Select any part of the system, or play a run.</p>
          <div className="mt-12"><SystemMap /></div>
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

      {/* testers: what a tester is, as the form */}
      <section className="border-t">
        <div className="mx-auto grid max-w-7xl items-center gap-12 px-6 py-24 lg:grid-cols-[1fr_1.3fr]">
          <div>
            <h2 className="text-3xl font-light md:text-4xl">Design the caller.</h2>
            <p className="mt-4 max-w-[52ch] text-muted-foreground">A tester is a character, not a script: who they are, how they sound, how they act. Describe one in a sentence and let AI draft it, or write it yourself. VATS creates it on your own platform account, and the situation comes from each test case.</p>
            <ul className="mt-8 grid gap-3 text-sm">
              {['Reuse one character across every suite', 'Voices and models listed live from your account', 'Import an agent you already have as a tester', 'Talk to it from your browser before a run'].map((t) => <li key={t} className="flex gap-3"><Check className="mt-0.5 size-4 shrink-0 text-primary" aria-hidden />{t}</li>)}
            </ul>
            <Link href="/docs/testers" className="mt-8 inline-flex items-center gap-2 text-primary hover:underline">Tester agents <ArrowRight className="size-4" /></Link>
          </div>
          <TesterCard />
        </div>
      </section>

      {/* privacy, drawn */}
      <section className="border-t">
        <div className="mx-auto max-w-7xl px-6 py-24">
          <div className="flex flex-wrap items-end justify-between gap-6">
            <div>
              <h2 className="text-3xl font-light md:text-4xl">Your data stays yours.</h2>
              <p className="mt-4 max-w-[60ch] text-muted-foreground">VATS runs on your server and sends nothing to us, or to anyone you haven’t chosen. No telemetry, no analytics, no VATS account.</p>
            </div>
            <div className="flex flex-wrap gap-6">
              <Link href="/security" className="inline-flex items-center gap-2 text-primary hover:underline">Security details <ArrowRight className="size-4" /></Link>
              <Link href="/docs/privacy" className="inline-flex items-center gap-2 text-primary hover:underline">Every connection <ArrowRight className="size-4" /></Link>
            </div>
          </div>
          <div className="mt-12"><DataBoundary /></div>
        </div>
      </section>

      {/* scoring */}
      <section className="border-t">
        <div className="mx-auto grid max-w-7xl items-center gap-12 px-6 py-24 lg:grid-cols-[1fr_1.2fr]">
          <div>
            <h2 className="text-3xl font-light md:text-4xl">A score you can argue with.</h2>
            <p className="mt-4 max-w-[52ch] text-muted-foreground">Every criterion has a rubric and a weight, including the measured ones. The judge writes down why it picked each level, and a person can override it with a note.</p>
            <ul className="mt-8 grid gap-3 text-sm">
              {['Scope each criterion per turn, per case or per call', 'Latency bands map to levels like any other rubric', 'Low-confidence calls go to a review queue', 'A summary after each run lists what to improve, and where'].map((t) => <li key={t} className="flex gap-3"><Check className="mt-0.5 size-4 shrink-0 text-primary" aria-hidden />{t}</li>)}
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
              <h3 className="text-xl">Listen live, or talk</h3>
              <p className="mt-3 text-sm text-white/85">Listen to any running call. Or talk to any agent yourself from the browser.</p>
            </div>
            <div className="bg-background p-8 md:col-span-2">
              <h3 className="text-xl">Compare versions</h3>
              <p className="mt-3 text-sm text-muted-foreground">Every run records the agent version, so two prompts or two models line up side by side.</p>
            </div>
            <div className="bg-background p-8 md:col-span-3">
              <h3 className="text-xl">Every case at once, or on a schedule</h3>
              <p className="mt-3 text-sm text-muted-foreground">Run a suite as one call, or give every case its own call and run them side by side. Batches fan a suite out across agents or repeats. Schedules run it hourly, daily or weekly.</p>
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

      {/* works with: logos by kind, with each connector's real status */}
      <section className="border-t">
        <div className="mx-auto max-w-7xl px-6 py-24">
          <h2 className="text-3xl font-light md:text-4xl">Works where your agents already run.</h2>
          <p className="mt-4 max-w-[60ch] text-muted-foreground">Bring your own keys: your platforms, your judge model, your speech-to-text. You pay each provider directly; VATS adds nothing on top.</p>
          <div className="mt-12 grid gap-10">
            {([['Voice platforms', BRANDS.voice], ['Judge models', BRANDS.models], ['Speech to text', BRANDS.speech]] as const).map(([t, items]) => (
              <div key={t} className="grid gap-3">
                <h3 className="text-sm text-muted-foreground">{t}</h3>
                <div className="flex flex-wrap gap-3">{items.map((b) => <LogoTile key={b.name} b={b} />)}</div>
              </div>
            ))}
          </div>
          <p className="mt-6 text-sm text-muted-foreground">{STATUS_LABEL['coming-soon']}: {comingSoon}.</p>
          <Link href="/integrations" className="mt-6 inline-flex items-center gap-2 text-primary hover:underline">All integrations <ArrowRight className="size-4" /></Link>
        </div>
      </section>

    </>
  );
}
