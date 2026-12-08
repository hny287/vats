import { pageMeta } from '@/lib/seo';
import Link from 'next/link';
import { C, DocTitle, H2, H3, Note, P, Pre, Table, UL } from '@/components/site/docs';

export const metadata = pageMeta('/docs/install');

export default function Install() {
  return (
    <>
      <DocTitle title="Installation">VATS is two Node.js processes (the web app and the run worker), a PostgreSQL database and a LiveKit server. The easiest way to run all of them is Docker Compose. A step-by-step walkthrough is on <Link href="/get-started" className="text-primary hover:underline">Get started</Link>.</DocTitle>

      <H2>Ways to run VATS</H2>
      <Table head={['Setup', 'Good for', 'What you run']} rows={[
        ['Docker Compose (recommended)', 'A team server, or trying VATS on a laptop', <>One command: Postgres, migrations, web app, worker, LiveKit and Caddy (HTTPS), from <C>docker/compose.yml</C></>],
        ['Without Docker', 'Writing adapters, or servers where you run Node directly', <><C>pnpm dev</C> or a production build + <C>pnpm worker</C>, LiveKit in Docker, your own Postgres</>],
        ['Managed database', 'Teams that already run Postgres', <>The manual setup with <C>DATABASE_URL</C> pointing at your managed Postgres 16</>],
      ]} />

      <H2>Docker Compose</H2>
      <P>Needs Docker Engine 24+ with the Compose plugin, about 4 GB of memory and 20 GB of disk. On a server, point a domain’s DNS at it and open TCP 80 and 443 (the app) and UDP 50000-50100 plus TCP 7881 (call audio).</P>
      <Pre title="terminal">{`git clone https://github.com/hny287/vats.git
cd vats
cp docker/.env.example docker/.env
openssl rand -hex 32    # run three times: POSTGRES_PASSWORD, APP_SECRET, LIVEKIT_API_SECRET`}</Pre>
      <Pre title="docker/.env">{`VATS_DOMAIN=vats.example.com      # your domain, or localhost to try it
POSTGRES_PASSWORD=<random>
APP_SECRET=<random>               # back this up: it encrypts your stored keys
LIVEKIT_API_KEY=vats
LIVEKIT_API_SECRET=<random>
LIVEKIT_NODE_IP=<your-server-public-ip>`}</Pre>
      <P><C>LIVEKIT_NODE_IP</C> is the address browsers and the worker send call audio to: the server’s public IP (find it in your hosting provider’s dashboard), or your computer’s network IP on a laptop.</P>
      <Pre title="terminal">{`docker compose -f docker/compose.yml --env-file docker/.env up -d --build`}</Pre>
      <P>This builds the VATS image and starts <C>postgres</C>, <C>migrate</C> (applies the migrations, then exits), <C>web</C>, <C>worker</C>, <C>livekit</C> and <C>caddy</C>. Caddy serves HTTPS and gets the certificate for your domain from Let’s Encrypt on the first request. Open <C>https://&lt;your domain&gt;</C> and create the admin account, then follow the <Link href="/docs/quickstart" className="text-primary hover:underline">Quickstart</Link>.</P>
      <Note>Already running nginx on 80 and 443? Set <C>VATS_HTTP_PORT</C> and <C>VATS_HTTPS_PORT</C> in <C>docker/.env</C> to free ports, or leave Caddy out and proxy your domain to the <C>web</C> container on <C>localhost:3000</C>, with <C>/rtc</C> to LiveKit. <C>docker/README.md</C> has the details and the everyday commands.</Note>

      <H3>Try it with the bundled test agents</H3>
      <P>Two local voice agents ship with VATS, so you can check the whole pipeline without a platform account or API keys. Start the stack with the <C>test</C> profile and queue a two-case run between them:</P>
      <Pre title="terminal">{`docker compose -f docker/compose.yml --env-file docker/.env --profile test up -d --build
docker compose -f docker/compose.yml --env-file docker/.env exec \\
  -e TEST_AGENTS_HOST=test-agents worker node_modules/.bin/tsx scripts/smoke.mts`}</Pre>
      <P>Open <strong>Runs</strong> to watch it. The smoke run scores latency and talk-overs only.</P>

      <H2>Without Docker</H2>
      <P>Run the web app and worker with Node directly. LiveKit still runs in a container. This page covers one machine for development; for a public server, continue with <Link href="/docs/deploy" className="text-primary hover:underline">Production deployment</Link>.</P>

      <H3>Prerequisites</H3>
      <UL items={[
        <>Node.js 22 and pnpm 11 (<C>corepack enable</C> gives you pnpm).</>,
        <>PostgreSQL 16, reachable from the machine.</>,
        <>Docker with Compose, for the LiveKit server.</>,
        <>About 2 GB of free RAM for a production build; more for <C>next dev</C>, which grows over a long session.</>,
      ]} />

      <H3>1. Get the code and install dependencies</H3>
      <Pre title="terminal">{`git clone https://github.com/hny287/vats.git
cd vats
pnpm install`}</Pre>
      <P>The repository’s <C>pnpm-workspace.yaml</C> allows esbuild’s build script (needed by <C>tsx</C>, which runs the worker and scripts). The Silero voice-activity model ships in <C>models/silero_vad.onnx</C> and runs through <C>onnxruntime-node</C>.</P>

      <H3>2. Create the database</H3>
      <Pre title="psql as a superuser">{`CREATE ROLE vats LOGIN PASSWORD 'choose-a-password';
CREATE DATABASE vats OWNER vats;`}</Pre>

      <H3>3. Configure the environment</H3>
      <Pre title="terminal">{`cp .env.example .env`}</Pre>
      <Pre title=".env">{`DATABASE_URL=postgres://vats:choose-a-password@localhost:5432/vats
APP_SECRET=<at least 16 random characters>
LIVEKIT_URL=ws://localhost:7880
LIVEKIT_API_KEY=<any key name>
LIVEKIT_API_SECRET=<at least 32 random characters>
PUBLIC_URL=http://localhost:3000
# LIVEKIT_NODE_IP=<your-server-public-ip>   (on a server only)`}</Pre>
      <P>Generate secrets with <C>openssl rand -base64 32</C>. Every variable is explained in <Link href="/docs/configuration" className="text-primary hover:underline">Configuration</Link>.</P>
      <P>Optional, for sign-in with Google or Microsoft (existing users only) and a separate session secret; leave them out to use email and password only:</P>
      <Pre title=".env (optional)">{`GOOGLE_CLIENT_ID=
GOOGLE_CLIENT_SECRET=
MICROSOFT_CLIENT_ID=
MICROSOFT_CLIENT_SECRET=
MICROSOFT_TENANT_ID=common
BETTER_AUTH_SECRET=       # defaults to APP_SECRET`}</Pre>
      <Note warn><C>APP_SECRET</C> encrypts every stored platform and model key. If you change it later, those keys can no longer be read and must be entered again. Back it up.</Note>

      <H3>4. Run the migrations</H3>
      <Pre title="terminal">{`pnpm db:migrate`}</Pre>
      <P>Migrations live in <C>db/migrations</C> and are applied in order. <C>pnpm db:down</C> rolls back the latest one.</P>

      <H3>5. Start LiveKit</H3>
      <P>LiveKit reads its keys from the same <C>.env</C> through Compose, and its settings from <C>docker/livekit/livekit.yaml</C>.</P>
      <Pre title="terminal">{`docker compose --env-file .env up -d livekit`}</Pre>
      <P>The container uses host networking. Signaling listens on port 7880 on this machine only; media uses UDP 50000 to 50100 and TCP 7881.</P>
      <Note>The address LiveKit gives browsers for live listening comes from <C>LIVEKIT_NODE_IP</C> in <C>.env</C>. Leave it unset for local development; on a server, set it to the server’s public IP (find it in your hosting provider’s dashboard).</Note>

      <H3>6. Start the web app and the worker</H3>
      <Pre title="two terminals">{`pnpm dev        # web app on http://localhost:3000
pnpm worker     # run worker: claims queued runs every 1.5 s`}</Pre>
      <P>Open <C>http://localhost:3000</C>, create the admin account and follow the <Link href="/docs/quickstart" className="text-primary hover:underline">Quickstart</Link>. Or create it from the command line:</P>
      <Pre title="terminal">{`pnpm user:add you@example.com "Your Name"            # admin by default
pnpm user:add colleague@example.com "Their Name" member  # admin, member, viewer or a custom role id`}</Pre>
      <P><C>pnpm dev</C> is for development. On a server, build once and run the production build with <C>next start</C>; see <Link href="/docs/deploy" className="text-primary hover:underline">Production deployment</Link>.</P>

      <H3>Check that it works</H3>
      <UL items={[
        <><C>curl http://localhost:3000/api/health</C> answers without signing in.</>,
        <>The worker prints <C>vats worker ready</C>.</>,
        <>With <C>pnpm test:agents</C> running, <C>pnpm smoke</C> queues a run that should finish as done within a minute or two.</>,
      ]} />

      <H2>Platforms that need a public URL</H2>
      <P>Some platforms call VATS back during a call: the tester’s <C>start_case</C> / <C>end_case</C> tools post to <C>PUBLIC_URL/api/markers</C>. Vapi only accepts https URLs. For local development, a tunnel (any HTTPS tunnel to port 3000) works; set <C>PUBLIC_URL</C> to the tunnel’s address and restart both processes. With Docker Compose and a real domain, <C>PUBLIC_URL</C> is already <C>https://</C> your domain. More on testers and their tools in <Link href="/docs/testers" className="text-primary hover:underline">Tester agents</Link>.</P>
    </>
  );
}
