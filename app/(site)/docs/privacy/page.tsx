import { pageMeta } from '@/lib/seo';
import Link from 'next/link';
import { C, DocTitle, H2, Note, P, Table, UL } from '@/components/site/docs';

export const metadata = pageMeta('/docs/privacy');

const a = 'text-primary hover:underline';

export default function Privacy() {
  return (
    <>
      <DocTitle title="Privacy and your data">VATS is self-hosted. Everything it stores stays on your server, and it sends nothing to its authors or to anyone else.</DocTitle>

      <H2>Everything stays on your server</H2>
      <P>Agents, suites, scoring sheets, runs, recordings, transcripts, scores, users, settings, keys and the audit log all live in your PostgreSQL database and your recordings folder (the <C>recordings</C> volume with Docker Compose), on your server. Recordings go to an S3 bucket only if you set one up.</P>
      <P>Your voice agents stay on their platforms. Their tools, prompts and data stay where they are; VATS starts sessions with them and listens.</P>

      <H2>No telemetry</H2>
      <P>VATS has no telemetry, no analytics, no phone-home, no VATS account and no licence check. Some libraries it uses report usage by default. VATS switches that off:</P>
      <Table head={['Library', 'Switched off with']} rows={[
        ['Next.js', <C key="n">NEXT_TELEMETRY_DISABLED=1</C>],
        ['Mastra (PostHog events)', <C key="m">MASTRA_TELEMETRY_DISABLED=1</C>],
        ['Better Auth', <C key="b">BETTER_AUTH_TELEMETRY=0</C>],
      ]} />
      <P>These are set in <C>lib/server/db.ts</C>, the module every server process loads first, and again in the npm scripts (<C>package.json</C>) and the Docker image (<C>docker/Dockerfile</C>).</P>
      <P>The public website pages load no third-party scripts, fonts or trackers. Fonts are self-hosted.</P>

      <H2>Every outbound connection</H2>
      <P>VATS only connects to services you connect, with your keys:</P>
      <Table head={['Service', 'When', 'What it gets']} rows={[
        ['Your voice platforms', 'Listing agents, creating testers, starting sessions, fetching transcripts and cost', 'What the platform needs for the call, with your API key'],
        ['Your judge model', 'Scoring, the run summary, AI drafting', 'The transcript, the test cases and the criteria. Not the audio.'],
        ['Your speech-to-text provider', 'Only if a scoring sheet uses “our STT”', 'Each side’s recording, to transcribe it'],
        ['Your notifications', 'Only if you set up webhooks, Slack or email', 'The run result you chose to send'],
        ['Google or Microsoft sign-in', 'Only if you set the client ids', 'The sign-in exchange for a user who chooses it'],
        ['Your S3 bucket', 'Only if you set one up', 'Recordings'],
        ['Let’s Encrypt', 'Only with the bundled Caddy and a real domain', 'A request for your HTTPS certificate'],
      ]} />
      <P>Nothing else. There is no VATS service to connect to.</P>

      <H2>Keys</H2>
      <P>Platform, model and other keys are encrypted at rest with AES-256-GCM, using a key derived from <C>APP_SECRET</C>. They are never sent back to the browser. Back up <C>APP_SECRET</C>: without it the stored keys can’t be read.</P>

      <H2>Keep even the judge local</H2>
      <P>Add a local model (Ollama, vLLM or any OpenAI-compatible server on your network) as the judge in <strong>Scorer models</strong>, and use the platform’s transcript instead of a cloud speech-to-text provider. Then nothing about a call leaves your network except the platform calls themselves. See <Link href="/docs/models" className={a}>LLM and STT providers</Link>.</P>
      <Note>More on accounts, roles, two-factor and the audit log: <Link href="/security" className={a}>Security</Link>.</Note>
    </>
  );
}
