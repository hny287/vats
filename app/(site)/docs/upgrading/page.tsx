import { pageMeta } from '@/lib/seo';
import { C, DocTitle, H2, Note, P, Pre, UL } from '@/components/site/docs';

export const metadata = pageMeta('/docs/upgrading');

export default function Upgrading() {
  return (
    <>
      <DocTitle title="Upgrades and backups" />

      <H2>Upgrade</H2>
      <P>Upgrade when no run or Talk session is in progress. Runs and Talk sessions that are live when the worker stops end as error.</P>
      <P><strong>Docker Compose:</strong> one command rebuilds the image, applies database migrations and restarts every service.</P>
      <Pre title="terminal">{`git pull
docker compose -f docker/compose.yml up -d --build`}</Pre>
      <P><strong>From source with pm2:</strong> one command does every step below. It refuses while a run or Talk session is queued or in progress (add <C>--force</C> to go ahead anyway), and if the build fails it puts the previous build back, so the site stays up on the old version.</P>
      <Pre title="terminal">{`pnpm vats:upgrade`}</Pre>
      <P>It expects the pm2 processes to be called <C>vats-web</C> and <C>vats-worker</C>; set <C>VATS_PM2_WEB</C> and <C>VATS_PM2_WORKER</C> if yours differ. The same steps by hand:</P>
      <Pre title="terminal">{`git pull
pnpm install --frozen-lockfile
pnpm db:migrate          # applies new files in db/migrations, in order
pm2 stop vats-web
pnpm build
pm2 restart vats-web vats-worker`}</Pre>
      <P>The web app serves the last build, so every code change needs <C>pnpm build</C> and a restart of the web app; worker changes need a worker restart.</P>
      <P>To undo the most recent migration: <C>pnpm db:down</C>. Migrations are written with Kysely; each file has an <C>up</C> and a <C>down</C>.</P>

      <H2>What to back up</H2>
      <UL items={[
        <>The Postgres database (<C>pg_dump vats</C>): agents, suites, sheets, runs, scores, settings and encrypted keys.</>,
        <><C>.env</C>, above all <C>APP_SECRET</C> (and <C>BETTER_AUTH_SECRET</C> if you set one). Without the same secret, a restored database can’t decrypt its stored keys.</>,
        <><C>data/recordings/</C>, unless recordings are copied to S3 and you’re fine losing local copies.</>,
      ]} />
      <Pre title="terminal">{`pg_dump --format=custom vats > vats-$(date +%F).dump
tar czf recordings-$(date +%F).tgz data/recordings`}</Pre>
      <Note warn>Never run <C>pnpm db:seed</C> on a real instance. It resets the database to sample data, and it refuses to run once real data exists.</Note>

      <H2>Rotating secrets</H2>
      <UL items={[
        <><strong>LiveKit key or secret:</strong> change both in <C>.env</C>, recreate the LiveKit container, restart the worker and the web app.</>,
        <><strong>BETTER_AUTH_SECRET:</strong> everyone is signed out; nothing else changes.</>,
        <><strong>APP_SECRET:</strong> everyone is signed out (unless <C>BETTER_AUTH_SECRET</C> is set), marker tokens of finished runs stop verifying (harmless), and every stored platform, model and S3 key has to be entered again.</>,
        <><strong>API keys:</strong> revoke in Settings → API keys and create a new one with the same permissions; nothing else changes. Keys can also be given an expiry when created.</>,
      ]} />
    </>
  );
}
