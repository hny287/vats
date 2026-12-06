import Link from 'next/link';
import { C, DocTitle, H2, Note, P, Table, UL } from '@/components/site/docs';

export const metadata = { title: 'Voice platforms · Docs · VATS' };

type Row = { id: string; name: string; status: string; fields: string; agents: string; session: string; markers: string; transcript: string; tester: string; notes?: React.ReactNode };

const PLATFORMS: Row[] = [
  { id: 'vapi', name: 'Vapi', status: 'Tested against a real account', fields: 'Private API key', agents: 'GET /assistant', session: 'POST /call with the vapi.websocket transport, raw PCM16 at 16 kHz both ways. Closing ends the call through the call’s control URL.', markers: 'Function tools pointing at /api/markers. Imported testers get the briefing and tools added for that call only.', transcript: 'Live final transcripts; afterwards from the call’s artifact.', tester: 'Yes', notes: <>Vapi only accepts https tool URLs, so <C>PUBLIC_URL</C> must be https.</> },
  { id: 'bolna', name: 'Bolna', status: 'Built from the API docs, not yet run against a real account', fields: 'API key', agents: 'GET /v2/agent/all', session: 'WebSocket to /chat/v1/<agent id>; a context message with the briefing first, then base64 PCM16 audio messages.', markers: 'None. Case segments come from the AI splitter or an even split.', transcript: 'Live text messages.', tester: 'Yes', notes: 'Testers created by VATS use Deepgram nova-3 at 16 kHz and linear16 audio, and need a voice from your account. The WebSocket route is the least certain part of this connector.' },
  { id: 'elevenlabs', name: 'ElevenLabs Agents', status: 'Not yet run against a real account', fields: 'API key (xi-api-key)', agents: 'GET /v1/convai/agents (paged)', session: 'Signed URL, then the Conversational AI WebSocket. Briefing, run id and marker token go in as dynamic variables. Output audio is resampled to 16 kHz.', markers: 'Two webhook tools on your account, created with the first tester; the token comes from the marker_token variable.', transcript: 'Live agent and user transcripts; afterwards from /v1/convai/conversations.', tester: 'Yes', notes: <>Imported testers without a <C>{'{{briefing}}'}</C> slot receive the briefing as a contextual update.</> },
  { id: 'telnyx', name: 'Telnyx', status: 'Not yet run against a real account', fields: 'API key', agents: 'GET /v2/ai/assistants', session: 'AI assistant conversation WebSocket at 16 kHz input; session.update with dynamic variables first. Output (24 kHz by default) is resampled to 16 kHz.', markers: 'Inline webhook tools with the token in the URL.', transcript: 'Live transcripts; afterwards from /ai/conversations/<id>/messages.', tester: 'Yes', notes: 'The session ends on Telnyx’s idle timeout or maximum duration.' },
  { id: 'retell', name: 'Retell', status: 'Not yet run against a real account (media path loop-tested)', fields: 'API key', agents: 'POST /v2/list-agents (paged)', session: 'POST /v3/create-web-call, then WebRTC to Retell’s gateway: Opus at 16 kHz mono, 20 ms frames, a control data channel for hang-up.', markers: 'Custom general tools with the token in the URL.', transcript: 'No live transcript; afterwards from /v2/get-call.', tester: 'Yes', notes: 'Deleting a tester also deletes its Retell LLM. The default tester voice is retell-Cimo.' },
  { id: 'livekit', name: 'LiveKit Agents', status: 'Not yet run against a real account', fields: 'Server URL, API key, API secret, agent names (comma-separated)', agents: 'No list API: the agent names you enter.', session: 'Creates a room on your LiveKit project, dispatches the named agent into it with the run id, role and briefing in its metadata, then joins as vats-caller.', markers: 'None.', transcript: 'None. Choose “our STT” on the scoring sheet.', tester: 'Target only' },
  { id: 'custom', name: 'Custom WebSocket', status: 'Tested with the bundled test agents', fields: 'Endpoint URL, bearer token', agents: 'You add agents by URL; each agent’s id is its WebSocket URL.', session: 'VATS dials your WebSocket. Documented protocol.', markers: 'Your agent posts to the markers URL it receives.', transcript: 'Optional transcript messages.', tester: 'Target only in the UI today', notes: <>Full protocol: <Link href="/docs/custom-agent" className="text-primary hover:underline">Custom WebSocket agents</Link>.</> },
];

export default function Platforms() {
  return (
    <>
      <DocTitle title="Voice platforms">Connect a platform once with an API key (Platforms page); VATS lists the agents on that account and can use any of them as a target, and most of them as testers.</DocTitle>

      <H2>Summary</H2>
      <Table head={['Platform', 'Credentials', 'Tester', 'Case markers', 'Status']} rows={PLATFORMS.map((p) => [<a key={p.id} href={`#${p.id}`} className="text-primary hover:underline">{p.name}</a>, p.fields, p.tester, p.markers.startsWith('None') ? 'No' : 'Yes', p.status])} />
      <Note>Every credential field is required when you add a connection. Keys are encrypted with <C>APP_SECRET</C> before they’re stored. <strong>Test connection</strong> calls the platform once and records the result.</Note>

      {PLATFORMS.map((p) => (
        <section key={p.id}>
          <H2 id={p.id}>{p.name}</H2>
          <p className="mt-2 text-sm text-muted-foreground">{p.status}</p>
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

      <H2>Twilio</H2>
      <P>Not supported. A Twilio voice agent can only be reached by a phone call or from a browser through the Voice JavaScript SDK, and VATS doesn’t place phone calls. It stays listed as unavailable.</P>

      <H2>Testers created by VATS</H2>
      <UL items={[
        'On platforms that support it, the Agents page can create a tester for you: persona, voice and model, with the briefing slot and the marker tools already set up.',
        'You can also import an existing agent as a tester. VATS adds the briefing (and the marker tools, where the platform allows it) for each call without changing the stored agent where it can.',
        'Voices and models offered in the tester form are fetched live from the platform when the connector supports it.',
      ]} />
    </>
  );
}
