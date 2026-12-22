import { pageMeta } from '@/lib/seo';
import Link from 'next/link';
import { C, DocTitle, H2, Note, P, Table } from '@/components/site/docs';

export const metadata = pageMeta('/docs');

const paths: [string, string, string][] = [
  ['/docs/quickstart', 'Quickstart', 'Run your first simulation in the web app.'],
  ['/docs/install', 'Installation', 'Get VATS running on your own machine or server, with Docker Compose or without.'],
  ['/docs/testers', 'Tester agents', 'Create the caller: a character with a persona, voice and model, on your platform account.'],
  ['/docs/privacy', 'Privacy and your data', 'What stays on your server, and every connection VATS makes.'],
  ['/docs/architecture', 'Architecture', 'How the web app, worker, database and room server fit together, and how the audio flows.'],
  ['/docs/platforms', 'Voice platforms', 'Connectors for Vapi, Bolna, ElevenLabs, Telnyx, Retell, LiveKit Agents and your own WebSocket agents, with the status of each.'],
  ['/docs/scoring', 'Scoring and judging', 'Sheets, criteria, rubrics, measured metrics and the LLM judge.'],
  ['/docs/api', 'REST API', 'Start runs and read results from CI.'],
];

export default function DocsHome() {
  return (
    <>
      <DocTitle title="VATS documentation">
        VATS, the Voice Agent Test Simulator, tests voice agents by putting a tester agent and your agent on a call with each other, letting them talk through your test cases, and scoring the call from the audio and the transcript.
      </DocTitle>

      <div className="grid gap-px border bg-border sm:grid-cols-2 rounded-[10px] overflow-hidden">
        {paths.map(([href, t, d]) => (
          <Link key={href} href={href} className="bg-background p-5 hover:bg-muted">
            <span className="block text-lg">{t}</span>
            <span className="mt-1 block text-sm text-muted-foreground">{d}</span>
          </Link>
        ))}
      </div>

      <H2>What VATS is</H2>
      <P>VATS is a self-hosted web app plus a background worker. It does not host voice agents. Both the agent you test (the <em>target</em>) and the agent that plays the caller (the <em>tester</em>) live on voice platforms you already use. For every run VATS:</P>
      <ol className="mt-4 grid list-decimal gap-2 pl-5 leading-7 text-foreground/85">
        <li>starts a session for each agent through that platform’s API,</li>
        <li>connects the two itself, like a phone line: each side’s audio goes to the other at real-time speed, and a LiveKit room on your server carries the call so you can listen in,</li>
        <li>records each side on its own track and detects speech on each track,</li>
        <li>lets the tester work through every test case in one call, or gives each case a call of its own, several at once, marking each case with tool calls,</li>
        <li>measures latency, talk-overs and silence from the audio, and has an LLM judge score the rest against your rubric,</li>
        <li>writes a summary of the run with what to improve in the agent.</li>
      </ol>
      <P>No phone numbers or SIP are involved. Sessions use the platforms’ web, WebSocket or WebRTC interfaces.</P>

      <H2>Words used in these docs</H2>
      <Table head={['Term', 'Meaning']} rows={[
        ['Target', 'The agent under test.'],
        ['Tester', 'An agent on one of your platforms that plays the caller, with a persona. VATS briefs it with the test cases at call time.'],
        ['Suite', 'A list of test cases. Each case has a key (c1, c2…), a title, the caller’s intent, details the caller knows and the expected outcome.'],
        ['Scoring sheet', 'A list of criteria. Each criterion is measured (from audio) or judged (by an LLM), has a scope (turn, case or call), a weight and a rubric.'],
        ['Run', 'One call between a tester and a target, using one suite and one sheet. A run covers the whole suite, or one case when the suite runs one call per case. It produces turns, case segments, metrics, scores and recordings.'],
        ['Batch', 'Many runs started together: one suite across several targets, the same run repeated, or a suite run one call per case. A schedule starts a batch hourly, daily or weekly.'],
        ['Talk session', 'You talking to one agent from your browser, to hear it before testing it.'],
        ['Connection', 'A stored API key for one platform account. Agents are fetched through connections.'],
        ['Adapter', 'A swappable implementation of one part of the system: a platform connector, an LLM, an STT provider, a VAD, storage or a notification channel.'],
      ]} />

      <H2>Requirements at a glance</H2>
      <Table head={['Component', 'Version used in development']} rows={[
        ['Node.js', <>22 (<C>node -v</C> → v22.x)</>],
        ['pnpm', '11'],
        ['PostgreSQL', '16'],
        ['LiveKit server', <>1.9, run by Docker Compose</>],
        ['Docker', 'With Compose: runs the whole stack (recommended), or only LiveKit in a manual install'],
        ['A public HTTPS URL', 'Needed for platforms that call VATS back (Vapi requires https tool URLs) and for listening to runs live'],
      ]} />
      <P>New here? <Link href="/get-started" className="text-primary hover:underline">Get started</Link> installs VATS with one Docker Compose command.</P>
      <Note>VATS is open source. If something in these docs doesn’t match the code, the code wins; please open an issue or a pull request.</Note>
    </>
  );
}
