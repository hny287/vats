import { C, DocTitle, H2, P, Table } from '@/components/site/docs';

export const metadata = { title: 'Troubleshooting · Docs · VATS' };

const issues: [string, React.ReactNode, React.ReactNode][] = [
  ['Runs stay queued', 'The worker isn’t running, or can’t reach the database.', <>Check that <C key="a">pnpm worker</C> is running and printed “vats worker ready”, and that its <C key="b">.env</C> matches the web app’s.</>],
  ['“The worker restarted while this run was in progress”', 'The worker stopped during a run. Platform sessions can’t be resumed.', 'Restart the worker only when nothing is live. Start the run again.'],
  ['Run ends as error right away', 'One side never connected.', 'The run’s error has the platform’s message. Test the connection on the Platforms page; check the agent still exists.'],
  ['No case segments, or cases look guessed', 'The tester never called start_case / end_case.', <>Check the tester has the marker tools (Bolna and LiveKit Agents don’t support them), that <C key="c">PUBLIC_URL</C> is reachable from the internet, and that it’s https for Vapi.</>],
  ['Judged criteria are “not scored”', 'No usable LLM, or no transcript for that stretch.', 'Add an enabled LLM with credentials. For platforms without transcripts, set the sheet’s transcript source to our STT.'],
  ['Listen live doesn’t connect', 'The browser can’t reach LiveKit.', <>Proxy <C key="d">/rtc</C> to 127.0.0.1:7880, open UDP 50000-50100 and TCP 7881, and set <C key="e">LIVEKIT_NODE_IP</C> to the server’s public IP.</>],
  ['API call with wait: true returns 504', 'A proxy timed out before the run finished.', <>Raise the proxy timeout (nginx <C key="f">proxy_read_timeout 1800s</C>) or poll <C key="g">GET /api/v1/runs/:id</C>.</>],
  ['Stored keys stopped working', <><C key="h">APP_SECRET</C> changed.</>, 'Restore the old secret, or enter the keys again.'],
  ['Pages return 502 during an upgrade', 'The web app is stopped while the build runs.', 'Expected for about a minute. Build elsewhere and copy .next over if you need zero downtime.'],
  ['The server runs out of memory', <><C key="i">next dev</C> grows over long sessions, and a full type check needs up to 3 GB.</>, 'Run the production build on servers, and don’t type-check next to a dev server.'],
];

export default function Troubleshooting() {
  return (
    <>
      <DocTitle title="Troubleshooting" />
      <Table head={['Symptom', 'Usual cause', 'Fix']} rows={issues.map(([a, b, c]) => [a, b, c])} />
      <H2>Where to look</H2>
      <P>The run report’s Traces tab shows every event, judge call and platform request for that run. The Platforms page shows each connection’s recent API calls, latency and errors. Worker logs (<C>pm2 logs vats-worker</C>) show claims, endings, alerts and notification failures.</P>
    </>
  );
}
