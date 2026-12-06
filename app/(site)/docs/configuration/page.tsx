import { C, DocTitle, H2, Note, P, Table } from '@/components/site/docs';

export const metadata = { title: 'Configuration · Docs · VATS' };

export default function Configuration() {
  return (
    <>
      <DocTitle title="Configuration">VATS has seven environment variables. Everything else (platforms, models, run limits, retention, storage, notifications) is configured in the app and stored in the database.</DocTitle>

      <H2>Environment variables</H2>
      <P>Both processes read <C>.env</C>: the web app through Next.js, the worker and scripts through <C>tsx --env-file=.env</C>. Restart both after a change.</P>
      <Table head={['Variable', 'Required', 'What it does']} rows={[
        [<C key="1">DATABASE_URL</C>, 'Yes', 'Postgres connection string.'],
        [<C key="2">APP_SECRET</C>, 'Yes', <>Signs session cookies and per-run marker tokens, and encrypts stored keys (AES-256-GCM with a key derived by Argon2id). At least 16 characters. Changing it signs everyone out and makes stored keys unreadable.</>],
        [<C key="3">LIVEKIT_URL</C>, 'Yes', <>Where the worker reaches your LiveKit server, e.g. <C>ws://127.0.0.1:7880</C>.</>],
        [<C key="4">LIVEKIT_API_KEY</C>, 'Yes', 'LiveKit key name. The same value is passed to the LiveKit container by Compose.'],
        [<C key="5">LIVEKIT_API_SECRET</C>, 'Yes', 'LiveKit secret, at least 32 characters.'],
        [<C key="7">LIVEKIT_NODE_IP</C>, 'Docker Compose', <>Read by the LiveKit container: the IP it advertises to browsers for live listening. <C>127.0.0.1</C> locally, the server’s public IP in production.</>],
        [<C key="6">PUBLIC_URL</C>, 'Yes for most platforms', <>The address people and platforms use to reach VATS. Used for marker tool URLs (<C>/api/markers</C>), report links in the API and notifications, and live listening (<C>wss://…/rtc</C>). Must be https for Vapi.</>],
      ]} />
      <P><C>TEST_AGENTS_PORT</C> is only read by the local test agents (<C>pnpm test:agents</C>).</P>

      <H2>Run defaults</H2>
      <P>Settings → Run defaults. Read by the worker when a run starts.</P>
      <Table head={['Setting', 'Default', 'Effect']} rows={[
        ['Max session length', '20 min', 'A run ends with “max duration reached” after this long (1 to 120).'],
        ['Grace after last case', '10 s', 'After the tester ends the last case, the call is ended this long afterwards.'],
        ['Silence threshold', '3 s', 'A gap longer than this counts as a silence in the metrics.'],
        ['Concurrent runs limit', '4 until saved', 'How many runs the worker executes at once (1 to 32). The form shows 8 as its starting value; the worker uses 4 until the setting is saved.'],
        ['First speaker, split long suites, retry session start', '', 'Stored, but not used by the worker yet.'],
      ]} />

      <H2>Recordings and data</H2>
      <Table head={['Setting', 'Default', 'Effect']} rows={[
        ['Keep recordings', '30 days', 'Audio older than this is deleted. The run, transcript and scores stay.'],
        ['Keep runs', '365 days', 'Runs older than this are deleted entirely. Runs in progress are never touched.'],
      ]} />
      <P>Retention runs when the worker starts and then every hour.</P>

      <H2>Recording storage</H2>
      <P>Recordings are always written to local disk first, under <C>data/recordings/&lt;run id&gt;/</C>: <C>tester.wav</C>, <C>target.wav</C> and a stereo <C>call.wav</C> (tester left, target right). When S3-compatible storage is the default store, finished recordings are also copied there; the local copy stays until retention removes it, and rescoring fetches it back from S3 if needed.</P>
      <Table head={['S3 field', 'Notes']} rows={[
        ['Endpoint', 'Any S3-compatible endpoint (path-style requests).'],
        ['Region', <>Defaults to <C>us-east-1</C>.</>],
        ['Bucket, access key id, secret access key', 'Required. The secret is encrypted at rest.'],
        ['Prefix', <>Key prefix, default <C>vats</C>.</>],
      ]} />

      <H2>Platforms and models</H2>
      <P>Platform connections (Platforms page) and LLM / STT models (Scorer models page) are covered in <a className="text-primary hover:underline" href="/docs/platforms">Voice platforms</a> and <a className="text-primary hover:underline" href="/docs/models">LLM and STT providers</a>. All keys are encrypted with <C>APP_SECRET</C> before they are stored.</P>
      <Note>Notifications (webhooks, Slack, email) are configured under Settings → Notifications. See <a className="text-primary hover:underline" href="/docs/webhooks">Webhooks and notifications</a>.</Note>
    </>
  );
}
