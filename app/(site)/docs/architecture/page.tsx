import { pageMeta } from '@/lib/seo';
import Link from 'next/link';
import { C, DocTitle, H2, Note, P, Pre, Table, UL } from '@/components/site/docs';
import { Architecture as Diagram } from '@/components/site/visuals';

export const metadata = pageMeta('/docs/architecture');

export default function Architecture() {
  return (
    <>
      <DocTitle title="Architecture">A Next.js web app, a Node.js worker, PostgreSQL and a self-hosted LiveKit server. The web app writes intent to the database; the worker does every call.</DocTitle>

      <Diagram />

      <H2>Components</H2>
      <Table head={['Part', 'Code', 'Job']} rows={[
        ['Web app', <C key="a">app/, components/, lib/server/</C>, 'UI (Next.js 15, React 19, shadcn/ui), sign-in (Better Auth), server actions, REST API, marker webhook, live-listen and Talk tokens. Queues runs and Talk sessions by inserting rows.'],
        ['Worker', <C key="b">worker/</C>, 'Claims queued runs and Talk sessions, creates rooms, opens platform sessions, connects the two agents, records, measures, scores, writes run summaries, records cost, starts scheduled batches, applies retention, sends notifications.'],
        ['Database', <C key="c">db/migrations/</C>, 'PostgreSQL 16 through Kysely. The only channel between the web app and the worker.'],
        ['Room server', <C key="d">docker-compose.yml</C>, 'LiveKit 1.9. One room per run (run-<id>), for listening in, and per Talk session (talk-<id>).'],
        ['Audio engine', <C key="e">lib/engine/</C>, 'PCM16 mono 16 kHz in 20 ms frames (320 samples), resampling, voice-activity detection (Silero or energy).'],
        ['Platform connectors', <C key="f">lib/adapters/platform/</C>, 'One file per voice platform, behind one interface.'],
      ]} />

      <H2>The audio path</H2>
      <P>Platform sessions never join VATS’s room themselves. For each side the worker opens a session through the platform connector, which hands VATS the agent’s audio as 16 kHz PCM16 frames and takes audio back.</P>
      <P>The worker passes each side’s audio straight to the other through a <em>pacer</em>. It plays audio at real-time speed, one 20 ms frame every 20 ms, even when a platform sends speech faster than that, fills silence when nobody talks, holds a 40 ms cushion at the start of each reply so a late packet doesn’t break a word, and drops queued audio when the listener starts talking over it. Each frame is recorded and measured as it is handed over. A copy of each side is published into the room for Listen live.</P>
      <Pre>{`tester platform ⇄ session ⇄ pacer ⇄ session ⇄ target platform
                              │
                 record + VAD per side, as each agent hears it
                              │
              copies ─── LiveKit room run-<id> ─── browsers listening`}</Pre>
      <P>Earlier versions routed the agents through the room itself: each side was a LiveKit participant, and a listener in the room recorded both tracks. That added about 45–160 ms in each direction (WebRTC buffering and Opus compression) and cut the upper half of the voice, so the agents now hear each other through VATS and the room only carries copies.</P>
      <P>A Talk session still goes through a room: VATS bridges the agent into it and your browser joins as the caller.</P>
      <P>Because each side is its own track, every turn is labelled by who spoke without diarisation, and timing comes from one clock: the call’s.</P>

      <H2>Who talks to whom</H2>
      <Table head={['From', 'To', 'What']} rows={[
        ['Browser', 'Web app', 'UI and server actions (signed session cookie)'],
        ['Browser', <C key="a">/api/auth</C>, 'Sign-in, two-factor, Google / Microsoft callbacks'],
        ['CI', <C key="1">/api/v1/…</C>, 'Start and read runs and batches (API key with per-resource permissions)'],
        ['Tester agent’s platform', <C key="2">/api/markers</C>, 'start_case / end_case tool calls (per-run signed token)'],
        ['Worker', 'Platform APIs', 'List agents, create sessions, fetch transcripts and call costs'],
        ['Worker', 'LiveKit', 'Create rooms; publish each side for listening; bridge agents into Talk sessions'],
        ['Worker', 'LLM / STT providers', 'Judge, case splitter, run summary, transcription'],
        ['Worker', 'Webhooks, Slack, SMTP, S3', 'Notifications and recording copies'],
        ['Browser', <C key="3">/rtc</C>, 'Listen-only LiveKit connection to a live run, or a Talk session (microphone in, agent out)'],
      ]} />

      <H2>Concurrency</H2>
      <P>The worker polls every 1.5 seconds and claims queued runs with <C>SELECT … FOR UPDATE SKIP LOCKED</C> up to the concurrency limit, and only while the LiveKit room limit (Settings → Room server) has a free room. A batch’s own limit applies too. Each run gets its own room and its own sessions, so runs share nothing. Calls connect one after another (joining a room briefly holds the worker’s thread), then run side by side. Rescore requests run alongside, one at a time per run.</P>
      <Note>Running more than one worker process against the same database is safe for claiming, because of row locks. It hasn’t been tested in practice. Failed sign-in counts are kept in the database, so they hold across web app processes and restarts.</Note>

      <H2>What is swappable</H2>
      <UL items={[
        <><strong>Platform connectors:</strong> one file plus one line in <C>lib/adapters/platform/index.ts</C>. See <Link href="/docs/extending" className="text-primary hover:underline">Writing an adapter</Link>.</>,
        <><strong>STT providers:</strong> one line in the provider table in <C>worker/stt.ts</C>.</>,
        <><strong>LLMs:</strong> Anthropic, OpenAI and Azure OpenAI natively; anything else through an OpenAI-compatible base URL (<C>lib/server/llm.ts</C>).</>,
        <><strong>VAD:</strong> <C>VadAdapter</C> in <C>lib/engine/vad.ts</C>; Silero and energy are built in.</>,
        <><strong>Storage, notifications, room server:</strong> fixed implementations today (local disk plus optional S3; webhooks, Slack and SMTP; LiveKit).</>,
      ]} />
    </>
  );
}
