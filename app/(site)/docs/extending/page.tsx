import { pageMeta } from '@/lib/seo';
import { C, DocTitle, H2, Note, P, Pre, UL } from '@/components/site/docs';

export const metadata = pageMeta('/docs/extending');

export default function Extending() {
  return (
    <>
      <DocTitle title="Writing an adapter">Adding a voice platform is one file in <C>lib/adapters/platform/</C> and one line in its index. This page walks through the interface.</DocTitle>

      <H2>The platform interface</H2>
      <Pre title="lib/adapters/platform/types.ts (shape)">{`interface PlatformAdapter {
  id: string; label: string; canHostTester: boolean;

  test(creds): Promise<{ ok: boolean; detail: string }>;        // check the key
  listAgents(creds): Promise<RemoteAgent[]>;                    // agents on the account
  getAgent(creds, remoteId);                                    // snapshot of one agent's config

  listVoices?(creds);  listModels?(creds);                      // for the tester form
  createTester?(creds, spec);  updateTester?(creds, id, spec);  deleteAgent?(creds, id);

  openSession(creds, input: OpenSessionInput): Promise<Session>; // start a live session
  fetchTranscript?(creds, remoteSessionId);                     // transcript after the call
  callCost?(creds, remoteSessionId): Promise<number | null>;    // USD; null while not final
}

type OpenSessionInput = {
  runId: string; role: 'tester' | 'target';
  agent: { remoteId: string; config: unknown };
  briefing?: string;                         // tester only
  markers?: { url: string; token: string };  // tester only
  waitForGreeting?: boolean;                 // tester only: the target greets first
};

interface Session {
  remoteSessionId?: string;
  transport: 'websocket' | 'webrtc' | 'livekit';
  joined: 'direct' | 'bridged';
  send(frame: Int16Array): void;             // audio from the other side, 20 ms at 16 kHz
  onAudio(cb: (frame: Int16Array) => void);  // audio from this agent
  onTranscript(cb);                          // optional live lines
  ended: Promise<{ reason: string }>;
  close(): Promise<void>;
}`}</Pre>

      <H2>Steps</H2>
      <UL items={[
        <>Create <C>lib/adapters/platform/yourplatform.ts</C> exporting an object that implements the interface.</>,
        <>Register it in <C>PLATFORM_ADAPTERS</C> in <C>lib/adapters/platform/index.ts</C>.</>,
        <>Add the platform and its credential fields to the platform list the UI renders (<C>PLATFORMS</C> in <C>lib/mock.ts</C>). Only listed fields are stored, and all of them are required. Its <C>status</C> and <C>statusNote</C> there are the one source for the app, the website and these docs: start at <C>in-development</C> and move to <C>beta</C> or <C>available</C> once it has run against a real account.</>,
        'Audio must be PCM16 mono at 16 kHz in 20 ms frames (320 samples) at the interface. Resample and re-frame inside the adapter; lib/engine/audio.ts has helpers.',
        <>For WebSocket platforms, <C>ws-session.ts</C> handles connect timeouts, framing and ending; the Telnyx and ElevenLabs adapters are short examples on top of it.</>,
        'Give the tester the briefing in whatever way the platform supports (a variable, a prompt addition, a first message) and, if it has tools, two webhook tools for start_case and end_case pointing at the markers URL with the token. Make the tool calls silent if the platform would otherwise speak while calling them.',
        'If the platform sends no live transcript, implement fetchTranscript: lines without times are placed on that side’s turns in order. Implement callCost if the platform reports what a call cost.',
        <>Record every platform request through <C>lib/server/api-log.ts</C> so the Platforms page shows health and latency.</>,
      ]} />

      <H2>Testing a connector</H2>
      <P>Self-checks live in <C>test/*.check.mts</C> and run with <C>tsx</C>; <C>test/bolna.check.mts</C> and <C>test/ws-session.check.mts</C> show how to test a connector against a fake server. Then run a real smoke test against an account with the Run page.</P>

      <H2>Other kinds</H2>
      <UL items={[
        <><strong>STT:</strong> one line in the provider table in <C>worker/stt.ts</C> (an AI SDK transcription model and its default model id).</>,
        <><strong>VAD:</strong> implement <C>VadAdapter</C> (<C>create()</C> returns an object with <C>push(frame, atMs)</C> and <C>flush(atMs)</C> that emit speech start/stop events), add it to <C>VADS</C> in <C>lib/engine/vad.ts</C>, and update the VAD choice in <C>worker/execute.ts</C>, which currently picks between silero and energy.</>,
        <><strong>LLM:</strong> add a branch to <C>buildModel</C> in <C>lib/server/llm.ts</C>, or use the OpenAI-compatible path, which needs no code.</>,
      ]} />
      <Note>Storage, notifications and the room server aren’t behind interfaces yet; changing them means editing <C>lib/server/storage.ts</C>, <C>lib/server/notify.ts</C> or <C>worker/room.ts</C>.</Note>
    </>
  );
}
