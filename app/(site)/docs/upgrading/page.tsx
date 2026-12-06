import { C, DocTitle, H2, Note, P, Pre, UL } from '@/components/site/docs';

export const metadata = { title: 'Upgrades and backups · Docs · VATS' };

export default function Upgrading() {
  return (
    <>
      <DocTitle title="Upgrades and backups" />

      <H2>Upgrade</H2>
      <P>Upgrade when no run is in progress. Runs that are live when the worker stops end as error.</P>
      <Pre title="terminal">{`git pull
pnpm install --frozen-lockfile
pnpm db:migrate          # applies new files in db/migrations, in order
pm2 stop vats-web
pnpm build
pm2 restart vats-web vats-worker`}</Pre>
      <P>To undo the most recent migration: <C>pnpm db:down</C>. Migrations are written with Kysely; each file has an <C>up</C> and a <C>down</C>.</P>

      <H2>What to back up</H2>
      <UL items={[
        <>The Postgres database (<C>pg_dump vats</C>): agents, suites, sheets, runs, scores, settings and encrypted keys.</>,
        <><C>.env</C>, above all <C>APP_SECRET</C>. Without the same secret, a restored database can’t decrypt its stored keys.</>,
        <><C>data/recordings/</C>, unless recordings are copied to S3 and you’re fine losing local copies.</>,
      ]} />
      <Pre title="terminal">{`pg_dump --format=custom vats > vats-$(date +%F).dump
tar czf recordings-$(date +%F).tgz data/recordings`}</Pre>
      <Note warn>Never run <C>pnpm db:seed</C> on a real instance. It resets the database to sample data, and it refuses to run once real data exists.</Note>

      <H2>Rotating secrets</H2>
      <UL items={[
        <><strong>LiveKit key or secret:</strong> change both in <C>.env</C>, recreate the LiveKit container, restart the worker and the web app.</>,
        <><strong>APP_SECRET:</strong> everyone is signed out, marker tokens of finished runs stop verifying (harmless), and every stored platform, model and S3 key has to be entered again.</>,
        <><strong>API keys:</strong> revoke in Settings → API keys and create a new one; nothing else changes.</>,
      ]} />
    </>
  );
}
