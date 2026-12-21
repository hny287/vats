import { pageMeta } from '@/lib/seo';
import { C, DocTitle, H2, P, Table } from '@/components/site/docs';

export const metadata = pageMeta('/docs/troubleshooting');

const issues: [string, React.ReactNode, React.ReactNode][] = [
  ['Runs stay queued', 'The worker isn’t running or can’t reach the database, or every LiveKit room is in use.', <>Check that <C key="a">pnpm worker</C> is running and printed “vats worker ready”, and that its <C key="b">.env</C> matches the web app’s. If its log says “waiting for a LiveKit room”, wait for runs or Talk sessions to finish, or raise Settings → Room server → Rooms at the same time. The LiveKit rooms page shows which rooms are open.</>],
  ['“This month’s spend has reached the cap”', 'The monthly spending cap in Settings → Cost is reached.', 'Raise or clear the cap; new runs start again next month otherwise.'],
  ['“The worker restarted while this run was in progress”', 'The worker stopped during a run. Platform sessions can’t be resumed.', 'Restart the worker only when nothing is live. Start the run again.'],
  ['Run ends as error right away', 'One side never connected.', 'The run’s error has the platform’s message. Test the connection on the Platforms page; check the agent still exists.'],
  ['Call ends after one case', 'The target closes the call once the caller agrees, confirms or says goodbye. The remaining cases score 0 as not reached and the run is marked Incomplete.', 'Reorder the suite so the case where the caller agrees or confirms comes last. The tester is already told to keep the call open, but some targets hang up regardless.'],
  ['No case segments, or cases look guessed', 'The tester never called start_case / end_case.', <>Check the tester has the marker tools (Bolna and LiveKit Agents don’t support them), that <C key="c">PUBLIC_URL</C> is reachable from the internet, and that it’s https for Vapi.</>],
  ['Judged criteria are “not scored”', 'No usable LLM, or no transcript for that stretch.', 'Add an enabled LLM with credentials. For platforms without transcripts, set the sheet’s transcript source to our STT.'],
  ['A criterion says “not tested”', 'Nothing in that case exercised it, so the judge left it out of the score.', 'Expected. Add a case that exercises it if you want it scored.'],
  ['Target lines show no transcript', 'The platform sends audio only during the call. Bolna does: its transcript is fetched from its executions API after the call.', 'Wait for the run to finish scoring. If it is still empty, check the Bolna connection, or set the sheet’s transcript source to our STT. Talk sessions with Bolna show no transcript.'],
  ['Microphone blocked without a prompt (Talk)', <>A <C key="m">Permissions-Policy</C> header denies the microphone, often from a shared nginx security snippet with <C key="n">microphone=()</C>.</>, <>Send <C key="o">Permissions-Policy: microphone=(self)</C> for the VATS site, reload, and allow the microphone when the browser asks. The site must be served over HTTPS.</>],
  ['Listen live or Talk doesn’t connect', 'The browser can’t reach LiveKit.', <>Proxy <C key="d">/rtc</C> to localhost:7880, open UDP 50000-50100 and TCP 7881, and set <C key="e">LIVEKIT_NODE_IP</C> to the server’s public IP.</>],
  ['API call with wait: true returns 504', 'A proxy timed out before the run finished.', <>Raise the proxy timeout (nginx <C key="f">proxy_read_timeout 1800s</C>) or poll <C key="g">GET /api/v1/runs/:id</C>.</>],
  ['Stored keys stopped working', <><C key="h">APP_SECRET</C> changed.</>, 'Restore the old secret, or enter the keys again.'],
  ['Pages return 502 during an upgrade', 'The web app is stopped while the build runs.', 'Expected for about a minute. Build elsewhere and copy .next over if you need zero downtime.'],
  ['A code change doesn’t show up', 'The web app serves the last production build.', <>Run <C key="p">pnpm build</C> and restart the web app; restart the worker for worker changes.</>],
  ['API returns 403 or 429', 'The key lacks the permission the endpoint needs (the message names it), or hit its hourly limit.', 'Create a key with that permission, or a higher hourly limit, in Settings → API keys.'],
  ['The server runs out of memory', <><C key="i">next dev</C> grows over long sessions, and a full type check needs up to 3 GB.</>, 'Run the production build on servers, and don’t type-check next to a dev server.'],
];

export default function Troubleshooting() {
  return (
    <>
      <DocTitle title="Troubleshooting" />
      <Table head={['Symptom', 'Usual cause', 'Fix']} rows={issues.map(([a, b, c]) => [a, b, c])} />
      <H2>Where to look</H2>
      <P>The run report’s Judge calls tab shows every judge call, and its Meta tab the tester brief and rescores. The Traces page lists every model call across runs: judge, run summary and case splitter, with their errors. The Platforms page shows each connection’s recent API calls, latency and errors. Worker logs (<C>pm2 logs vats-worker</C>) show claims, endings, alerts and notification failures.</P>
    </>
  );
}
