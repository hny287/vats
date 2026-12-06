import Link from 'next/link';
import { C, DocTitle, H2, Note, P, Pre, Steps } from '@/components/site/docs';

export const metadata = { title: 'Quickstart · Docs · VATS' };

export default function Quickstart() {
  return (
    <>
      <DocTitle title="Quickstart">From a fresh install to a scored run. This assumes VATS is already running; if not, start with <Link href="/docs/install" className="text-primary hover:underline">Installation</Link>.</DocTitle>

      <H2>1. Create the admin account</H2>
      <P>Open VATS in a browser. With no users in the database, the sign-in page shows <strong>Create the admin account</strong>. The first account becomes the admin. Passwords need at least 12 characters and are stored as Argon2id hashes. Nobody can sign up after that; add more people from the command line (see <Link href="/docs/cli" className="text-primary hover:underline">Scripts and CLI</Link>).</P>

      <H2>2. Set up the pieces of a run</H2>
      <Steps items={[
        ['Connect a platform', <P key="a"><strong>Platforms</strong> → add a connection with your API key for Vapi, Bolna or another platform. Use <strong>Test connection</strong>; VATS then fetches the agents on that account.</P>],
        ['Choose a tester', <P key="b"><strong>Agents</strong> → pick an agent to play the caller and give it a persona. Testers live on your platforms too; VATS briefs them with the test cases when the call starts.</P>],
        ['Choose a target', <P key="c">Any fetched agent can be a target. VATS records the target’s version on every run so results stay comparable.</P>],
        ['Write a suite', <P key="d"><strong>Suites</strong> → add cases. Give each the caller’s intent, the details the caller knows and the outcome you expect. Keep keys short (<C>c1</C>, <C>c2</C>); the tester uses them in its markers.</P>],
        ['Build a scoring sheet', <P key="e"><strong>Sheets</strong> → add criteria. Mark each one measured or judged, pick its scope (turn, case or call), give it a weight and write its rubric. See <Link href="/docs/scoring" className="text-primary hover:underline">Scoring and judging</Link>.</P>],
        ['Add a judge model', <P key="f"><strong>Scorer models</strong> → add an LLM with your key. Without one, measured criteria still score and judged criteria are left unscored.</P>],
      ]} />

      <H2>3. Run it</H2>
      <P><strong>Run</strong> → pick tester, target, suite and sheet, then start. The run is queued; the worker picks it up within about two seconds. While it is live you can listen in, follow the transcript and press Stop (VATS scores what was recorded). When it finishes, the report shows the score, every criterion with the judge’s reasoning, per-case results, both recordings and the transcript.</P>

      <H2>4. Or try it without a platform account</H2>
      <P>The repository includes two local test agents that speak from prerecorded clips, and a smoke script that registers them with a two-case suite and queues a run. Useful to check that LiveKit, the worker and scoring work before you connect a real platform.</P>
      <Pre title="terminal">{`pnpm test:agents          # starts the local test agents (keep it running)
pnpm smoke                # registers them, creates a 2-case suite, queues a run
pnpm smoke <sheetId>      # same, scored with a specific sheet`}</Pre>
      <Note>The smoke run uses the first scoring sheet in the database unless you pass a sheet id, so create a sheet first.</Note>

      <H2>5. Automate</H2>
      <P>Once a run works from the UI, start the same run from CI with the <Link href="/docs/api" className="text-primary hover:underline">REST API</Link>, and send results to Slack, email or your own endpoint with <Link href="/docs/webhooks" className="text-primary hover:underline">notifications</Link>.</P>
    </>
  );
}
