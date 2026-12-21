import { pageMeta } from '@/lib/seo';
import Link from 'next/link';
import { C, DocTitle, H2, Note, P, Pre, Table, UL } from '@/components/site/docs';

export const metadata = pageMeta('/docs/configuration');

export default function Configuration() {
  return (
    <>
      <DocTitle title="Configuration">VATS needs seven environment variables, plus a few optional ones for sign-in. Everything else (platforms, models, run limits, scoring, cost, people, retention, storage, notifications) is configured in the app and stored in the database.</DocTitle>

      <H2>Environment variables</H2>
      <P>Both processes read <C>.env</C>: the web app through Next.js, the worker and scripts through <C>tsx --env-file=.env</C>. Restart both after a change.</P>
      <Table head={['Variable', 'Required', 'What it does']} rows={[
        [<C key="1">DATABASE_URL</C>, 'Yes', 'Postgres connection string.'],
        [<C key="2">APP_SECRET</C>, 'Yes', <>Signs per-run marker tokens and encrypts stored keys (AES-256-GCM with a key derived by Argon2id). Also signs sign-in sessions unless <C>BETTER_AUTH_SECRET</C> is set. At least 16 characters. Changing it makes stored keys unreadable (and signs everyone out if it signs sessions).</>],
        [<C key="3">LIVEKIT_URL</C>, 'Yes', <>Where the worker reaches your LiveKit server, e.g. <C>ws://localhost:7880</C>.</>],
        [<C key="4">LIVEKIT_API_KEY</C>, 'Yes', 'LiveKit key name. The same value is passed to the LiveKit container by Compose.'],
        [<C key="5">LIVEKIT_API_SECRET</C>, 'Yes', 'LiveKit secret, at least 32 characters.'],
        [<C key="7">LIVEKIT_NODE_IP</C>, 'Docker Compose', <>Read by the LiveKit container: the IP it advertises to browsers for live listening. Leave it unset locally (this machine only); in production, the server’s public IP (find it in your hosting provider’s dashboard).</>],
        [<C key="6">PUBLIC_URL</C>, 'Yes for most platforms', <>The address people and platforms use to reach VATS. Used for marker tool URLs (<C>/api/markers</C>), report links in the API and notifications, and live listening (<C>wss://…/rtc</C>). Must be https for Vapi.</>],
      ]} />
      <P><C>TEST_AGENTS_PORT</C> is only read by the local test agents (<C>pnpm test:agents</C>).</P>

      <H2>Sign-in</H2>
      <P>Sign-in runs on Better Auth, in the same database: email and password (Argon2id hashes, at least 12 characters), two-factor with an authenticator app and backup codes, and password reset by email through the SMTP server set in Settings → Notifications. Nobody can sign up; people are added in Settings → Team or with <C>pnpm user:add</C>.</P>
      <Table head={['Variable', 'Required', 'What it does']} rows={[
        [<C key="1">BETTER_AUTH_SECRET</C>, 'No', <>Signs sign-in sessions. Defaults to <C>APP_SECRET</C>. Changing it signs everyone out.</>],
        [<><C key="2">GOOGLE_CLIENT_ID</C>, <C key="s">GOOGLE_CLIENT_SECRET</C></>, 'No', 'Both set: shows “Sign in with Google”.'],
        [<C key="3">MICROSOFT_CLIENT_ID</C>, 'No', <>With <C>MICROSOFT_CLIENT_SECRET</C> and optionally <C>MICROSOFT_TENANT_ID</C> (default <C>common</C>): shows “Sign in with Microsoft”.</>],
      ]} />
      <P>Google and Microsoft sign-in work only for people who already have an account with the same email; they don’t create accounts. Register these redirect URLs with the provider:</P>
      <Pre>{`<PUBLIC_URL>/api/auth/callback/google
<PUBLIC_URL>/api/auth/callback/microsoft`}</Pre>
      <P>People can link Google or Microsoft to their account, change their password, set up two-factor and sign out other devices in Settings → Account and security.</P>

      <H2>Run defaults</H2>
      <P>Settings is one page per section, grouped as You, Workspace, Integrations and Infrastructure. Each section needs its own permission.</P>
      <P>Settings → Run defaults. Read by the worker when a run starts.</P>
      <Table head={['Setting', 'Default', 'Effect']} rows={[
        ['Longest session', '20 min', 'A run ends with “max duration reached” after this long (1 to 120). Run test → Call setup → Max minutes per call sets it for one run.'],
        ['Grace after the last case', '10 s', 'Once the tester has ended every case, the call is ended this long afterwards.'],
        ['Runs at the same time', '4', 'How many runs the worker executes at once (1 to 32). Batches, and runs with one call per case, can set a lower limit of their own.'],
        ['Silence threshold', '3 s', 'A target’s silence longer than this counts in the metrics.'],
        ['Retry a failed start', 'On', 'If a platform can’t start a session, try once more after 3 seconds before failing the run.'],
      ]} />
      <P>Who speaks first is set on each tester, by its first line.</P>

      <H2>Workspace</H2>
      <Table head={['Section', 'Setting', 'Default', 'Effect']} rows={[
        ['General', 'Name, time zone', 'UTC', 'Every date in the app is shown in the workspace time zone, and schedules run in it.'],
        ['Scoring', 'Send to review below', '60%', 'Judgments with lower confidence go to the review queue.'],
        ['Scoring', 'Regression baseline', '7 days', 'A run is compared with the same target’s runs from this window.'],
        ['Cost', 'Monthly spending cap', '0 (none)', 'New runs, batches and scheduled runs are refused once this month’s runs have cost this much.'],
        ['Cost', 'Your rates', 'List prices', 'Per million tokens for models, per minute for platforms. Used instead of the built-in prices.'],
        ['Security', 'Require two-factor', 'Off', 'Everyone must set up two-factor before using the app.'],
        ['Security', 'Session length', '7 days', '1 to 30 days.'],
        ['Security', 'Lockout', '8 attempts, 15 min', 'Failed sign-ins for one email from one address before sign-in is blocked, and for how long. Kept in the database, so a restart doesn’t reset it.'],
        ['Room server', 'Rooms at the same time', '10', 'LiveKit rooms open at once, for runs and Talk sessions together. The rest wait for a free room.'],
      ]} />

      <H2>Team and roles</H2>
      <P>Settings → Team and roles. Built-in roles: <strong>Admin</strong> (everything), <strong>Member</strong> (runs tests and manages agents, suites, sheets, schedules and regressions) and <strong>Viewer</strong> (sees everything, changes nothing). Admins can add custom roles, each a set of resource and action permissions such as <C>run:create</C> or <C>sheet:update</C>. Pages, server actions and API routes check the exact permission they need.</P>
      <P>Settings → Audit log records who changed what (people, roles, keys, settings, connections, runs) and every sign-in and failed sign-in. Only admins see it by default.</P>

      <H2>Recordings and data</H2>
      <P>Settings → Recordings and data.</P>
      <Table head={['Setting', 'Default', 'Effect']} rows={[
        ['Keep recordings', '30 days', 'Audio older than this is deleted. The run, transcript and scores stay.'],
        ['Keep runs', '365 days', 'Runs older than this are deleted entirely. Runs in progress are never touched.'],
      ]} />
      <P>Retention runs when the worker starts and then every hour. The same page can delete old data right away, export all runs as CSV or JSON, and set up S3-compatible storage.</P>

      <H2>Recording storage</H2>
      <P>Recordings are always written to local disk first, under <C>data/recordings/&lt;run id&gt;/</C>: <C>tester.wav</C>, <C>target.wav</C> and a stereo <C>call.wav</C> (tester left, target right). When S3-compatible storage is the default store, finished recordings are also copied there; the local copy stays until retention removes it, and rescoring fetches it back from S3 if needed.</P>
      <Table head={['S3 field', 'Notes']} rows={[
        ['Endpoint', 'Any S3-compatible endpoint (path-style requests).'],
        ['Region', <>Defaults to <C>us-east-1</C>.</>],
        ['Bucket, access key id, secret access key', 'Required. The secret is encrypted at rest.'],
        ['Prefix', <>Key prefix, default <C>vats</C>.</>],
      ]} />

      <H2>Platforms and models</H2>
      <P>Platform connections (Platforms page) and LLM / STT models (Scorer models page) are covered in <Link className="text-primary hover:underline" href="/docs/platforms">Voice platforms</Link> and <Link className="text-primary hover:underline" href="/docs/models">LLM and STT providers</Link>. All keys are encrypted with <C>APP_SECRET</C> before they are stored.</P>
      <Note>Notifications (webhooks, Slack, email) are configured under Settings → Notifications. See <Link className="text-primary hover:underline" href="/docs/webhooks">Webhooks and notifications</Link>.</Note>
    </>
  );
}
