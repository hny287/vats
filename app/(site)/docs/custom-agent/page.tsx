import { pageMeta } from '@/lib/seo';
import { C, DocTitle, H2, Note, P, Pre, Table, UL } from '@/components/site/docs';

export const metadata = pageMeta('/docs/custom-agent');

export default function CustomAgent() {
  return (
    <>
      <DocTitle title="Custom WebSocket agents">Test any voice agent that can speak WebSocket: your own stack, a platform VATS has no connector for yet, or a mock. This is protocol version 1.</DocTitle>

      <H2>Connecting</H2>
      <UL items={[
        <>Add a <strong>Custom WebSocket</strong> connection with an endpoint URL and a bearer token. The URL is only used for <strong>Test connection</strong>.</>,
        <>Add agents by their WebSocket URL; the URL is the agent’s id and is what VATS dials for each run.</>,
        <>VATS connects as a client and sends <C>Authorization: Bearer &lt;token&gt;</C> when a token is set. The socket must open within 15 seconds.</>,
      ]} />

      <H2>Messages</H2>
      <Table head={['Direction', 'Frame', 'Content']} rows={[
        ['VATS → agent', 'Text, first', <C key="s">{'{"type":"start","run_id":"…","role":"tester"|"target","briefing":string|null,"sample_rate":16000,"markers":{"url":"…","token":"…"}|null}'}</C>],
        ['Both ways', 'Binary', 'Raw PCM16 little-endian, mono, 16 kHz. VATS sends 20 ms frames (640 bytes); yours can be any length.'],
        ['Agent → VATS', 'Text, optional', <C key="t">{'{"type":"transcript","speaker":"agent"|"user","text":"…","at_ms":1234}'}</C>],
        ['Either way', 'Text', <><C key="e">{'{"type":"end","reason":"…"}'}</C>. VATS sends it when the run ends. Closing the socket also ends the session.</>],
      ]} />
      <P><C>briefing</C> and <C>markers</C> are only set for the tester role. Only <C>speaker: "agent"</C> transcript lines are kept: each side reports its own words.</P>
      <P>The same connection is used for <strong>Talk to this agent</strong>: VATS connects with the agent’s own role, <C>run_id</C> set to the Talk session’s id and no briefing, and your browser is on the other side of the audio.</P>

      <H2>Case markers (tester role)</H2>
      <P>A tester marks each case by posting to the markers URL it received:</P>
      <Pre>{`POST <markers.url>
Authorization: Bearer <markers.token>
Content-Type: application/json

{ "tool": "start_case", "case_id": "c1" }`}</Pre>
      <P><C>tool</C> is <C>start_case</C> or <C>end_case</C>; <C>case_id</C> matches <C>c</C> followed by 1 to 3 digits. The endpoint also accepts the token and tool as query parameters (<C>?tool=start_case&amp;token=…</C>) with <C>case_id</C> in the body, which is how the platform connectors wire their webhook tools.</P>

      <H2>A minimal target in Node.js</H2>
      <Pre title="agent.mjs">{`import { WebSocketServer } from 'ws';

const wss = new WebSocketServer({ port: 8765 });
wss.on('connection', (ws) => {
  ws.on('message', (data, isBinary) => {
    if (!isBinary) {
      const msg = JSON.parse(data.toString());
      if (msg.type === 'start') console.log('run', msg.run_id, 'as', msg.role);
      if (msg.type === 'end') ws.close();
      return;
    }
    // data: PCM16 mono 16 kHz from the other side.
    // Run your STT → LLM → TTS here and send PCM16 16 kHz back:
    // ws.send(pcmBuffer);
  });
});`}</Pre>
      <Note>The repository’s <C>test/agents/server.mts</C> is a complete reference: two agents that play prerecorded clips, one of them a tester that posts markers.</Note>
    </>
  );
}
