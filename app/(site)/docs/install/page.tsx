import Link from 'next/link';
import { C, DocTitle, H2, H3, Note, P, Pre, Table, UL } from '@/components/site/docs';

export const metadata = { title: 'Installation · Docs · VATS' };

export default function Install() {
  return (
    <>
      <DocTitle title="Installation">VATS is two Node.js processes (the web app and the run worker), a PostgreSQL database and a LiveKit server. This page gets all four running on one machine for development. For a public server, continue with <Link href="/docs/deploy" className="text-primary hover:underline">Production deployment</Link>.</DocTitle>

      <H2>Ways to run VATS</H2>
      <Table head={['Setup', 'Good for', 'What you run']} rows={[
        ['Local development', 'Trying VATS, writing adapters', <><C>pnpm dev</C> + <C>pnpm worker</C>, LiveKit in Docker, local Postgres</>],
        ['Single server', 'A team instance', <>Production build under a process manager (pm2 or systemd), nginx with HTTPS in front, LiveKit in Docker</>],
        ['Managed database', 'Teams that already run Postgres', <>Same as above with <C>DATABASE_URL</C> pointing at your managed Postgres 16</>],
      ]} />
      <Note>There is no all-in-one container image for the web app and worker yet. LiveKit is the only service shipped as a Docker Compose file. Contributions welcome.</Note>

      <H2>Prerequisites</H2>
      <UL items={[
        <>Node.js 22 and pnpm 11 (<C>corepack enable</C> gives you pnpm).</>,
        <>PostgreSQL 16, reachable from the machine.</>,
        <>Docker with Compose, for the LiveKit server.</>,
        <>About 2 GB of free RAM for a production build; more for <C>next dev</C>, which grows over a long session.</>,
      ]} />

      <H2>1. Get the code and install dependencies</H2>
      <Pre title="terminal">{`git clone https://github.com/hny287/vats.git
cd vats
pnpm install`}</Pre>
      <P>The repository’s <C>pnpm-workspace.yaml</C> allows esbuild’s build script (needed by <C>tsx</C>, which runs the worker and scripts). The Silero voice-activity model ships in <C>models/silero_vad.onnx</C> and runs through <C>onnxruntime-node</C>.</P>

      <H2>2. Create the database</H2>
      <Pre title="psql as a superuser">{`CREATE ROLE vats LOGIN PASSWORD 'choose-a-password';
CREATE DATABASE vats OWNER vats;`}</Pre>

      <H2>3. Configure the environment</H2>
      <Pre title="terminal">{`cp .env.example .env`}</Pre>
      <Pre title=".env">{`DATABASE_URL=postgres://vats:choose-a-password@127.0.0.1:5432/vats
APP_SECRET=<at least 16 random characters>
LIVEKIT_URL=ws://127.0.0.1:7880
LIVEKIT_API_KEY=<any key name>
LIVEKIT_API_SECRET=<at least 32 random characters>
PUBLIC_URL=http://127.0.0.1:3000
LIVEKIT_NODE_IP=127.0.0.1`}</Pre>
      <P>Generate secrets with <C>openssl rand -base64 32</C>. Every variable is explained in <Link href="/docs/configuration" className="text-primary hover:underline">Configuration</Link>.</P>
      <Note warn><C>APP_SECRET</C> encrypts every stored platform and model key. If you change it later, those keys can no longer be read and must be entered again. Back it up.</Note>

      <H2>4. Run the migrations</H2>
      <Pre title="terminal">{`pnpm db:migrate`}</Pre>
      <P>Migrations live in <C>db/migrations</C> and are applied in order. <C>pnpm db:down</C> rolls back the latest one.</P>

      <H2>5. Start LiveKit</H2>
      <P>LiveKit reads its keys from the same <C>.env</C> through Compose, and its settings from <C>docker/livekit/livekit.yaml</C>.</P>
      <Pre title="terminal">{`docker compose --env-file .env up -d livekit`}</Pre>
      <Pre title="docker/livekit/livekit.yaml">{`port: 7880
bind_addresses:
  - 127.0.0.1
rtc:
  tcp_port: 7881
  port_range_start: 50000
  port_range_end: 50100
  use_external_ip: false
room:
  empty_timeout: 60
  departure_timeout: 20`}</Pre>
      <Note>The address LiveKit gives browsers for live listening comes from <C>LIVEKIT_NODE_IP</C> in <C>.env</C>. <C>127.0.0.1</C> is right for local development; on a server, use its public IP.</Note>
      <P>The container uses host networking. Signaling stays on 127.0.0.1:7880; media uses UDP 50000 to 50100 and TCP 7881.</P>

      <H2>6. Start the web app and the worker</H2>
      <Pre title="two terminals">{`pnpm dev        # web app on http://127.0.0.1:3000
pnpm worker     # run worker: claims queued runs every 1.5 s`}</Pre>
      <P>Open <C>http://127.0.0.1:3000</C>, create the admin account and follow the <Link href="/docs/quickstart" className="text-primary hover:underline">Quickstart</Link>.</P>

      <H3>Check that it works</H3>
      <UL items={[
        <><C>curl http://127.0.0.1:3000/api/health</C> answers without signing in.</>,
        <>The worker prints <C>vats worker ready</C>.</>,
        <>With <C>pnpm test:agents</C> running, <C>pnpm smoke</C> queues a run that should finish as done within a minute or two.</>,
      ]} />

      <H2>Platforms that need a public URL</H2>
      <P>Some platforms call VATS back during a call: the tester’s <C>start_case</C> / <C>end_case</C> tools post to <C>PUBLIC_URL/api/markers</C>. Vapi only accepts https URLs. For local development, a tunnel (any HTTPS tunnel to port 3000) works; set <C>PUBLIC_URL</C> to the tunnel’s address and restart both processes.</P>
    </>
  );
}
