import { pageMeta } from '@/lib/seo';
import { C, DocTitle, H2, Note, P, Pre, Table } from '@/components/site/docs';

export const metadata = pageMeta('/docs/cli');

export default function Cli() {
  return (
    <>
      <DocTitle title="Scripts and CLI">Everything is a <C>pnpm</C> script in <C>package.json</C>. Scripts that touch the database read <C>.env</C>.</DocTitle>

      <Table head={['Command', 'What it does']} rows={[
        [<C key="1">pnpm dev</C>, 'Web app in development mode (turbopack) on localhost'],
        [<C key="2">pnpm build</C>, 'Production build'],
        [<C key="3">pnpm start</C>, 'Serve the production build (next start) on localhost (add -p to pick a port). Rebuild after every code change.'],
        [<C key="4">pnpm worker</C>, 'Start the run worker'],
        [<C key="5">pnpm db:migrate</C>, 'Apply all pending migrations'],
        [<C key="6">pnpm db:down</C>, 'Roll back the latest migration'],
        [<C key="7">pnpm db:types</C>, <>Regenerate <C key="t">lib/server/db-types.ts</C> from the live schema. Run it after adding a migration.</>],
        [<C key="8">pnpm user:add</C>, 'Add a user (see below)'],
        [<C key="9">pnpm test:agents</C>, <>Start the two local test agents (port from <C key="p">TEST_AGENTS_PORT</C>)</>],
        [<C key="10">pnpm smoke [sheetId]</C>, 'Register the test agents and a two-case suite, then queue a run'],
        [<C key="11">pnpm db:seed</C>, 'Reset to sample data. Development only; refuses once real data exists'],
        [<C key="12">pnpm lint</C>, 'ESLint'],
      ]} />

      <H2>Adding users</H2>
      <Pre>{`pnpm user:add <email> "<name>" [role]`}</Pre>
      <P>The role is <C>admin</C> (default), <C>member</C>, <C>viewer</C>, or the id of a custom role made in Settings → Team and roles. The password (at least 12 characters) is asked for at a hidden prompt, or read from stdin when piped. Admins can also add people in Settings → Team and roles.</P>

      <H2>Self-checks</H2>
      <P>Focused checks live in <C>test/*.check.mts</C> (measurement, alerts, audio, the case splitter, STT, WebSocket and WebRTC sessions, connectors, permissions, schedules, the tester brief). Run one with:</P>
      <Pre>{`pnpm tsx test/measure.check.mts`}</Pre>

      <H2>Type checking</H2>
      <Pre>{`NODE_OPTIONS=--max-old-space-size=3000 pnpm tsc --noEmit`}</Pre>
      <Note warn>A full type check needs up to 3 GB of memory. On a small server, don’t run it next to a dev server.</Note>
    </>
  );
}
