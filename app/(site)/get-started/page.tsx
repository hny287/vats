import { pageMeta } from '@/lib/seo';
import Link from 'next/link';
import { ArrowRight, BookOpen, Sparkles } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Code, PageHead, Section, Tiles } from '@/components/site/shell';
import { BRANDS, LogoTile, Mark, siGithub } from '@/components/site/logos';
import { CopyUrl } from '@/components/site/copy-url';
import { VERSION } from '@/lib/version';
import { INSTALL_PROMPT } from '@/lib/install-prompt';
import { SystemMap } from '@/components/site/system-map';
import { Architecture, RunTimeline } from '@/components/site/visuals';

const GITHUB = 'https://github.com/hny287/vats';

export const metadata = pageMeta('/get-started');

const link = 'text-primary underline-offset-4 hover:underline dark:text-[#78a9ff]';

function Step({ n, title, children }: { n: number; title: string; children: React.ReactNode }) {
  return (
    <li className="grid gap-4 border-t py-8 first:border-t-0 first:pt-0 md:grid-cols-[3rem_minmax(0,1fr)]">
      <span className="grid size-10 place-items-center rounded-full bg-primary text-sm font-medium text-primary-foreground">{n}</span>
      <div className="grid min-w-0 gap-4">
        <h3 className="text-xl">{title}</h3>
        {children}
      </div>
    </li>
  );
}

export default function GetStarted() {
  return (
    <>
      <PageHead eyebrow={`Get started · v${VERSION}`} title="Run VATS on your own machine.">
        <p>VATS is open source and self-hosted: your agents, recordings and keys stay on your server, and you bring your own API keys. One Docker Compose command builds and starts everything. It takes about ten minutes on a fresh server.</p>
        <div className="mt-8"><CopyUrl url={GITHUB} /></div>
        <div className="mt-4 flex flex-wrap gap-3">
          <Button asChild><a href="#ai-install"><Sparkles /> Install with your AI agent</a></Button>
          <Button asChild variant="outline"><a href="#docker">Install with Docker <ArrowRight data-icon="inline-end" /></a></Button>
          <Button asChild variant="outline"><a href={GITHUB} target="_blank" rel="noopener noreferrer"><Mark icon={siGithub} className="size-4" /> View on GitHub</a></Button>
          <Button asChild variant="ghost"><Link href="/docs"><BookOpen /> Read the docs</Link></Button>
        </div>
      </PageHead>

      <Section id="ai-install" title="Install with your AI agent" intro="Paste this prompt into Claude Code, Cursor, Codex or any coding agent that can run commands on your server. It follows the Docker steps below, asks you for your domain and IP, and never prints your secrets.">
        <Code>{INSTALL_PROMPT}</Code>
      </Section>


      <Section id="why" title="Why VATS" intro="Testing a voice agent by calling it yourself doesn't scale, and text-only evals miss what callers actually hear: slow replies, long silences, talking over people.">
        <Tiles items={[
          ['Agents test agents', 'A tester agent with a persona calls yours and works through every test case out loud, the way a real caller would. Run it on every change, not once before launch.'],
          ['Measured from the audio', 'Each side has its own audio track, so latency, long silences, talk-overs and barge-ins are measured, not guessed from a transcript.'],
          ['Scores you can argue with', 'Every criterion has a rubric. Your LLM picks a level, quotes the transcript and says how sure it is; unsure calls go to a person to review. Each run ends with a summary of what to fix.'],
          ['Your agents stay put', 'No porting, no phone numbers, no SIP. VATS starts a session on the platform your agent already runs on and connects the tester to it on a private line.'],
          ['Catches regressions', 'Schedule runs hourly, daily or weekly, compare versions, and get an alert when a score or latency slips, through webhooks, Slack or email.'],
          ['Yours to run', 'Self-hosted and open source (GPL-3.0). Your data, recordings and keys never leave your server, and there is no VATS account or per-seat fee.'],
        ]} />
      </Section>

      <Section id="privacy" title="Your data stays yours" intro="VATS runs on your server and sends nothing to us, or to anyone you haven't chosen.">
        <Tiles items={[
          ['Nothing sent to us', 'No telemetry, no analytics, no phone-home, no VATS account and no licence check. The usage reporting some libraries do by default (Next.js, Mastra, Better Auth) is switched off in the code.'],
          ['All of it on your server', 'Agents, suites, sheets, runs, recordings, transcripts, scores, people, settings and the audit log live in your own database and your own disk.'],
          ['Your agents stay yours', 'Your agents, their prompts and their tools stay on your platform accounts. Testers VATS creates are created in your account too, where you can see and edit them.'],
          ['Only what you connect', 'VATS only talks to the services you add, with your keys: your voice platforms, your judge model, your speech-to-text, your notifications and storage. Plus Let’s Encrypt for the HTTPS certificate.'],
          ['Keep the judge in-house', 'Point the judge at a local model (Ollama or vLLM) and no transcript leaves your network.'],
          ['The details', <>Encryption, sign-in, roles, API keys and the audit log are on the <Link href="/security" className={link}>security page</Link>; every outbound connection is listed in <Link href="/docs/privacy" className={link}>privacy and your data</Link>.</>],
        ]} />
      </Section>

      <Section id="byok" title="Bring your own keys" intro="VATS has no usage fees and no markup. You connect your own accounts and pay each provider directly, at your rates.">
        <div className="grid gap-10">
          <Tiles items={[
            ['Your platform accounts', 'Add your Vapi or Bolna key and VATS lists the agents already on that account. Each call is billed by the platform as usual.'],
            ['Your judge model', 'Any Anthropic, OpenAI or Azure model, or anything OpenAI-compatible: OpenRouter, Groq, or a local Ollama or vLLM server if nothing may leave your network.'],
            ['Your speech-to-text', 'Optional: score from your own transcript instead of the platform’s. Deepgram, AssemblyAI, ElevenLabs, Gladia, Rev.ai, Whisper and more.'],
            ['Encrypted at rest', 'Keys are encrypted with AES-256-GCM using a key derived from your APP_SECRET, and never sent back to the browser.'],
            ['Every run’s real cost', 'VATS reads the charge from each platform’s own API and prices the judge’s tokens, so each report shows what that run cost. Set your own rates if you have a deal.'],
            ['A spending cap', 'Set a monthly limit; once it’s reached, new runs wait until next month or until you raise it.'],
          ]} />
          {([['Voice platforms', BRANDS.voice], ['Judge models', BRANDS.models], ['Speech to text', BRANDS.speech], ['Your stack', BRANDS.stack]] as const).map(([t, items]) => (
            <div key={t} className="grid gap-3">
              <h3 className="text-lg">{t}</h3>
              <div className="flex flex-wrap gap-3">{items.map((b) => <LogoTile key={b.name} b={b} />)}</div>
            </div>
          ))}
          <p className="text-sm text-muted-foreground">Status of each platform connector: <Link href="/integrations" className={link}>integrations</Link>.</p>
        </div>
      </Section>

      <Section id="architecture" title="How it all fits together" intro="Everything you install, everything it talks to, and what happens during a run. Select any part, or play a run.">
        <div className="grid gap-16">
          <SystemMap />
          <div className="grid gap-6">
            <h3 className="text-2xl font-light">Inside one call</h3>
            <p className="max-w-3xl text-muted-foreground">VATS connects the two agents and passes each one’s audio to the other at real-time speed. It records each side on its own track as it goes, so it knows exactly who spoke when, then measures and judges.</p>
            <Architecture />
            <RunTimeline />
          </div>
        </div>
      </Section>

      <Section title="What you need" intro="A Linux server or your own computer. Your voice agents stay on their platforms; VATS only needs to reach them over the internet.">
        <Tiles items={[
          ['Docker', <>Docker Engine 24+ with the Compose plugin (or Docker Desktop on macOS and Windows). Check with <code className="font-mono">docker compose version</code>.</>],
          ['A machine', '2 CPU cores and 4 GB of memory, plus 20 GB of disk for the image, the database and recordings. More cores if you run many calls at once.'],
          ['A domain (for a server)', 'DNS pointing at the server, so VATS gets an HTTPS certificate automatically. Platforms like Vapi need an https address to reach VATS. On a laptop, localhost is enough to try it.'],
          ['Open ports', 'TCP 80 and 443 for the app, and UDP 50000-50100 plus TCP 7881 for call audio (LiveKit).'],
          ['A voice platform', <>An account on a platform VATS connects to, such as Vapi (see <Link href="/integrations" className={link}>integrations</Link>). Not needed to try it: VATS ships two local test agents.</>],
          ['A judge model', 'An API key for an LLM (Anthropic, OpenAI, Azure OpenAI or any OpenAI-compatible server). It scores the judged criteria. Measured criteria work without it.'],
        ]} />
      </Section>

      <Section id="docker" title="Install with Docker Compose" intro="Recommended. Starts Postgres, the database migrations, the web app, the worker, LiveKit and Caddy (HTTPS) on one private network.">
        <ol className="grid">
          <Step n={1} title="Get the code">
            <p className="text-muted-foreground">Download VATS from GitHub into a new <code className="font-mono">vats</code> folder and go into it. Everything else runs from this folder.</p>
            <Code>{`git clone https://github.com/hny287/vats.git
cd vats`}</Code>
          </Step>
          <Step n={2} title="Configure">
            <p className="text-muted-foreground">Make your own settings file from the example. It holds your domain and secrets, and stays on your server (git ignores it).</p>
            <Code>{`cp docker/.env.example docker/.env`}</Code>
            <p className="text-muted-foreground">Make three random secrets, one per line, and paste them into the file below:</p>
            <Code>{`openssl rand -hex 32; openssl rand -hex 32; openssl rand -hex 32`}</Code>
            <p className="text-muted-foreground">Then open <code className="font-mono">docker/.env</code> in any editor and fill in these lines. <code className="font-mono">LIVEKIT_NODE_IP</code> is your server&apos;s public IP, shown in your hosting provider&apos;s dashboard.</p>
            <Code>{`# docker/.env
VATS_DOMAIN=vats.example.com      # your domain, or localhost to try it
POSTGRES_PASSWORD=<random>
APP_SECRET=<random>               # back this up: it encrypts your stored keys
LIVEKIT_API_KEY=vats
LIVEKIT_API_SECRET=<random>
LIVEKIT_NODE_IP=<your-server-public-ip>   # call audio goes to it`}</Code>
          </Step>
          <Step n={3} title="Start">
            <p className="text-muted-foreground">Build the VATS image and start every container in the background. It also creates the database tables before the app starts.</p>
            <Code>{`docker compose -f docker/compose.yml --env-file docker/.env up -d --build`}</Code>
            <p className="text-muted-foreground">The first build takes a few minutes. Check that everything is up with <code className="font-mono">docker compose -f docker/compose.yml ps</code>: <code className="font-mono">migrate</code> exits once the database is ready, the rest keep running.</p>
          </Step>
          <Step n={4} title="Create your account">
            <p className="text-muted-foreground">Open <code className="font-mono">https://your-domain</code>. The first account you create becomes the admin; add your team later in Settings → Team and roles.</p>
          </Step>
          <Step n={5} title="Run your first test">
            <p className="text-muted-foreground">Connect a platform, add a judge model, then make a tester, a test suite and a scoring sheet, and press <span className="font-medium text-foreground">Run test</span>. The <Link href="/docs/quickstart" className={link}>quickstart</Link> walks through each step.</p>
          </Step>
        </ol>
      </Section>

      <Section id="local" title="Try it on your laptop" intro="Same setup, no domain and no platform account: VATS ships two local voice agents that act out a short test.">
        <div className="grid gap-4">
          <p className="max-w-3xl text-muted-foreground">In <code className="font-mono">docker/.env</code> set <code className="font-mono">VATS_DOMAIN=localhost</code>, and <code className="font-mono">LIVEKIT_NODE_IP</code> to your computer&apos;s local network IP (not localhost: the worker container sends call audio to it). Then start the stack with the test agents and queue a two-case run between them:</p>
          <Code>{`docker compose -f docker/compose.yml --env-file docker/.env --profile test up -d --build
docker compose -f docker/compose.yml --env-file docker/.env exec \\
  -e TEST_AGENTS_HOST=test-agents worker node_modules/.bin/tsx scripts/smoke.mts`}</Code>
          <p className="max-w-3xl text-muted-foreground">Open <code className="font-mono">https://localhost</code> (accept the local certificate), create your account and open <span className="font-medium text-foreground">Runs</span> to watch it. No API keys are used: the smoke test scores latency and talk-overs only.</p>
        </div>
      </Section>

      <Section id="testers" title="Create your tester agents" intro="A tester is the caller VATS sends to your agent: a character with a persona, reused across all your test cases.">
        <div className="grid gap-10">
          <ol className="grid">
            <Step n={1} title="Describe the caller">
              <p className="text-muted-foreground">In <span className="font-medium text-foreground">Agents → New tester</span>, describe the caller in a sentence (&ldquo;a busy small-business owner who interrupts&rdquo;) and let AI draft the character with your judge model, or fill it in yourself.</p>
            </Step>
            <Step n={2} title="Shape the character">
              <p className="text-muted-foreground"><span className="font-medium text-foreground">Persona</span> (who they are), <span className="font-medium text-foreground">tonality</span> (how they sound), <span className="font-medium text-foreground">behaviour</span> (interrupting, pushback), <span className="font-medium text-foreground">patience</span>, a <span className="font-medium text-foreground">voice</span> and a <span className="font-medium text-foreground">model</span> picked live from your platform account, and an optional first line. The situation (order numbers, problems, goals) stays out: it comes from each test case.</p>
            </Step>
            <Step n={3} title="Save: it's created in your account">
              <p className="text-muted-foreground">VATS creates the tester on your platform account (Vapi today) with its case markers wired in, silently. It&apos;s yours: it shows up in your platform dashboard, and edits in VATS update it there. Already have an agent you&apos;d like to use? Import it as a tester instead; VATS adds the briefing at call time without changing it.</p>
            </Step>
            <Step n={4} title="Hear it, then run">
              <p className="text-muted-foreground">Press <span className="font-medium text-foreground">Talk</span> on its page to hear it from your browser. In a run it gets every test case, never says it&apos;s a test, waits for your agent&apos;s greeting and keeps the call going until each case is covered. Test suites and scoring sheets can be drafted with AI the same way.</p>
            </Step>
          </ol>
          <p className="text-sm text-muted-foreground">More in <Link href="/docs/testers" className={link}>tester agents</Link>.</p>
        </div>
      </Section>

      <Section id="manual" title="Install without Docker" intro="For servers where you'd rather run the app directly. LiveKit still runs in a container.">
        <div className="grid gap-4">
          <p className="max-w-3xl text-muted-foreground">Needs Node.js 22, pnpm 11, PostgreSQL 16 and Docker (for LiveKit only).</p>
          <Code>{`git clone https://github.com/hny287/vats.git && cd vats
pnpm install
cp .env.example .env              # DATABASE_URL, APP_SECRET, LIVEKIT_*, PUBLIC_URL
pnpm db:migrate
docker compose up -d livekit      # LiveKit on this machine
pnpm build && pnpm start          # web app
pnpm worker                       # run worker (second terminal or process manager)`}</Code>
          <p className="max-w-3xl text-muted-foreground">For a server, run both under pm2 or systemd behind nginx with HTTPS: see <Link href="/docs/install" className={link}>installation</Link> and <Link href="/docs/deploy" className={link}>production deployment</Link>.</p>
        </div>
      </Section>

      <Section id="open-source" title="Open source" intro="VATS is free software under the GNU General Public License v3.0. Read the code, run it anywhere, and send improvements back.">
        <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
          <a href={GITHUB} target="_blank" rel="noopener noreferrer" className="group grid content-between gap-6 rounded-[10px] border bg-[#0b0d12] p-8 text-white dark:border-white/15">
            <Mark icon={siGithub} className="size-10" />
            <div>
              <p className="font-mono text-sm text-white/70">github.com/hny287/vats</p>
              <p className="mt-2 text-2xl font-light">Get the code on GitHub</p>
              <p className="mt-4 inline-flex items-center gap-2 text-sm text-[#78a9ff]">Open the repository <ArrowRight className="size-4 transition-transform group-hover:translate-x-1" aria-hidden /></p>
            </div>
          </a>
          <Tiles cols="sm:grid-cols-2" items={[
            ['Report a bug', <><a href={`${GITHUB}/issues`} target="_blank" rel="noopener noreferrer" className={link}>Open an issue</a> with what you did and what happened.</>],
            ['Add a platform', <>A connector is one file. See <Link href="/docs/extending" className={link}>writing an adapter</Link>.</>],
            ['Self-checks', <>Focused checks for measurement, scoring and sessions live in <code className="font-mono">test/</code>.</>],
            ['License', <><a href={`${GITHUB}/blob/main/LICENSE`} target="_blank" rel="noopener noreferrer" className={link}>GPL-3.0</a>: use it, change it, share your changes.</>],
          ]} />
        </div>
      </Section>

      <Section title="Keep it running">
        <Tiles items={[
          ['Update', <>Pull and rebuild; migrations run on their own: <code className="font-mono">git pull</code> then the same <code className="font-mono">up -d --build</code>.</>],
          ['Back up', <>The database (<code className="font-mono">pg_dump</code> from the postgres container), the <code className="font-mono">recordings</code> volume and <code className="font-mono">docker/.env</code>.</>],
          ['Logs', <><code className="font-mono">docker compose -f docker/compose.yml logs -f worker</code>, and Settings → System in the app for the worker&apos;s health and queue.</>],
          ['Add people', <>In the app (Settings → Team and roles), or from the server: <code className="font-mono">exec web node_modules/.bin/tsx scripts/user-add.mts</code>.</>],
          ['Stuck?', <>The <Link href="/docs/troubleshooting" className={link}>troubleshooting guide</Link> covers calls that don&apos;t connect, no audio, a blocked microphone and more.</>],
          ['Already running VATS?', <>Open your VATS address and sign in.</>],
        ]} />
      </Section>
    </>
  );
}
