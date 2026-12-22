import { pageMeta } from '@/lib/seo';
import Link from 'next/link';
import { C, DocTitle, H2, Note, P, Table, UL } from '@/components/site/docs';
import { PLANNED_PLATFORMS, PLATFORMS as META, STATUS_LABEL, type PlatformId } from '@/lib/mock';

export const metadata = pageMeta('/docs/platforms');

type Row = { id: PlatformId; name: string; fields: string; agents: string; session: string; markers: string; transcript: string; tester: string; notes?: React.ReactNode };

const ROWS: Row[] = [
  { id: 'vapi', name: 'Vapi', fields: 'Private API key', agents: 'GET /assistant', session: 'POST /call with the vapi.websocket transport, raw PCM16 at 16 kHz both ways (or μ-law at 8 kHz for Phone line). Closing ends the call with end-call over its socket. Calls between Vapi agents are connected directly.', markers: 'Non-blocking function tools pointing at /api/markers, set to say nothing when called. Imported testers get the briefing and tools added for that call only.', transcript: 'Live final transcripts; afterwards from the call’s artifact. The call’s cost and Vapi’s own per-reply timing are read from Vapi.', tester: 'Yes', notes: <>Vapi only accepts https tool URLs, so <C>PUBLIC_URL</C> must be https.</> },
  { id: 'bolna', name: 'Bolna', fields: 'API key', agents: 'GET /v2/agent/all', session: 'Bolna’s web call: WebSocket to /web-call/v1/<agent id>. An init message (with the briefing for a tester) first, then base64 PCM16 audio both ways. Bolna’s audio is resampled to 16 kHz.', markers: 'None. Case segments come from the AI splitter or an even split.', transcript: 'Audio only during the call. Afterwards the transcript and the call’s cost are fetched from Bolna’s executions API.', tester: 'Yes (not yet tested as a tester)', notes: 'Testers created by VATS use Deepgram nova-3 at 16 kHz and linear16 audio, and need a voice from your account.' },
  { id: 'elevenlabs', name: 'ElevenLabs Agents', fields: 'API key (xi-api-key)', agents: 'GET /v1/convai/agents (paged)', session: 'Signed URL, then the Conversational AI WebSocket. Briefing, run id and marker token go in as dynamic variables. Output audio is resampled to 16 kHz.', markers: 'Two webhook tools on your account, created with the first tester; the token comes from the marker_token variable.', transcript: 'Live agent and user transcripts; afterwards from /v1/convai/conversations.', tester: 'Yes', notes: <>Imported testers without a <C>{'{{briefing}}'}</C> slot receive the briefing as a contextual update.</> },
  { id: 'telnyx', name: 'Telnyx', fields: 'API key', agents: 'GET /v2/ai/assistants', session: 'AI assistant conversation WebSocket at 16 kHz input; session.update with dynamic variables first. Output (24 kHz by default) is resampled to 16 kHz.', markers: 'Inline webhook tools with the token in the URL.', transcript: 'Live transcripts; afterwards from /ai/conversations/<id>/messages.', tester: 'Yes', notes: 'The session ends on Telnyx’s idle timeout or maximum duration.' },
  { id: 'retell', name: 'Retell', fields: 'API key', agents: 'POST /v2/list-agents (paged)', session: 'POST /v3/create-web-call, then WebRTC to Retell’s gateway: Opus at 16 kHz mono, 20 ms frames, a control data channel for hang-up.', markers: 'Custom general tools with the token in the URL.', transcript: 'No live transcript; afterwards from /v2/get-call, with the call’s cost.', tester: 'Yes', notes: 'Deleting a tester also deletes its Retell LLM. The default tester voice is retell-Cimo.' },
  { id: 'livekit', name: 'LiveKit Agents', fields: 'Server URL, API key, API secret, agent names (comma-separated)', agents: 'No list API: the agent names you enter.', session: 'Creates a room on your LiveKit project, dispatches the named agent into it with the run id, role and briefing in its metadata, then joins as vats-caller.', markers: 'None.', transcript: 'None. Choose “our STT” on the scoring sheet.', tester: 'Target only' },
  { id: 'custom', name: 'Custom WebSocket', fields: 'Endpoint URL, bearer token', agents: 'You add agents by URL; each agent’s id is its WebSocket URL.', session: 'VATS dials your WebSocket. Documented protocol.', markers: 'Your agent posts to the markers URL it receives.', transcript: 'Optional transcript messages.', tester: 'Target only in the UI today', notes: <>Full protocol: <Link href="/docs/custom-agent" className="text-primary hover:underline">Custom WebSocket agents</Link>.</> },
];

// Status comes from lib/mock.ts, the one source for the app, the website and these docs.
const status = (id: PlatformId) => { const m = META.find((x) => x.id === id)!; return { label: STATUS_LABEL[m.status], note: m.statusNote }; };
const twilio = META.find((x) => x.id === 'twilio')!;

export default function Platforms() {
  return (
    <>
      <DocTitle title="Voice platforms">Connect a platform once with an API key (Platforms page); VATS lists the agents on that account and can use any of them as a target, and most of them as testers.</DocTitle>

      <H2>Summary</H2>
      <Table head={['Platform', 'Credentials', 'Tester', 'Case markers', 'Status']} rows={[
        ...ROWS.map((p) => [<a key={p.id} href={`#${p.id}`} className="text-primary hover:underline">{p.name}</a>, p.fields, p.tester, p.markers.startsWith('None') ? 'No' : 'Yes', status(p.id).label]),
        [<a key="twilio" href="#twilio" className="text-primary hover:underline">Twilio</a>, '', 'No', 'No', STATUS_LABEL[twilio.status]],
        ...PLANNED_PLATFORMS.map((p) => [p.label, '', '', '', STATUS_LABEL['coming-soon']]),
      ]} />
      <Table head={['Status', 'Meaning']} rows={[
        [STATUS_LABEL.available, 'Tested end to end on a real account.'],
        [STATUS_LABEL.beta, 'Partly tested.'],
        [STATUS_LABEL['in-development'], 'Built, not yet run against a real account.'],
        [STATUS_LABEL['coming-soon'], 'No connector yet.'],
      ]} />
      <Note>Every credential field is required when you add a connection. Keys are encrypted with <C>APP_SECRET</C> before they’re stored. <strong>Test connection</strong> calls the platform once and records the result.</Note>

      {ROWS.map((p) => (
        <section key={p.id}>
          <H2 id={p.id}>{p.name}</H2>
          <p className="mt-2 text-sm text-muted-foreground">{status(p.id).label}: {status(p.id).note}</p>
          <Table head={['', '']} rows={[
            ['Credentials', p.fields],
            ['Agent list', p.agents],
            ['Session and audio', p.session],
            ['Case markers', p.markers],
            ['Transcript', p.transcript],
            ['Can be a tester', p.tester],
          ]} />
          {p.notes && <P>{p.notes}</P>}
        </section>
      ))}

      <H2 id="twilio">Twilio</H2>
      <p className="mt-2 text-sm text-muted-foreground">{STATUS_LABEL[twilio.status]}: {twilio.statusNote}</p>
      <P>A Twilio voice agent can only be reached by a phone call or from a browser through the Voice JavaScript SDK, and VATS doesn’t place phone calls.</P>

      <H2>Coming soon</H2>
      <P>No connector yet for {PLANNED_PLATFORMS.map((p) => p.label).join(', ')}. Until then, an agent you can put behind a WebSocket can be tested as a <Link href="/docs/custom-agent" className="text-primary hover:underline">Custom WebSocket agent</Link>.</P>

      <H2>Testers created by VATS</H2>
      <P>How to create one, and what it is told at run time: <Link href="/docs/testers" className="text-primary hover:underline">Tester agents</Link>.</P>
      <UL items={[
        'On platforms that support it, the Agents page can create a tester for you: persona, voice and model, with the briefing slot and the marker tools already set up.',
        'You can also import an existing agent as a tester. VATS adds the briefing (and the marker tools, where the platform allows it) for each call without changing the stored agent where it can.',
        'Voices and models offered in the tester form are fetched live from the platform when the connector supports it.',
      ]} />

      <H2>Platform cost</H2>
      <P>Where the connector can read it, a run’s cost includes what the platform charged for each side’s call: Vapi and Retell from the call, Bolna from its executions API once the execution is completed. A per-minute rate you set for a platform in Settings → Cost takes precedence; without either, that side’s cost is left out of the total.</P>
    </>
  );
}
