import { pageMeta } from '@/lib/seo';
import Link from 'next/link';
import { C, DocTitle, H2, H3, Note, P, Pre, Table, UL } from '@/components/site/docs';

export const metadata = pageMeta('/docs/deploy');

export default function Deploy() {
  return (
    <>
      <DocTitle title="Production deployment">One Linux server running the production build of the web app, the worker, Postgres and LiveKit, with nginx and HTTPS in front.</DocTitle>

      <H2>The quick way: Docker Compose</H2>
      <P>One command builds VATS and runs everything in containers on a private network: Postgres, migrations, the web app, the worker, LiveKit, and Caddy for HTTPS (certificates are automatic, and <C>/rtc</C> and the microphone header for Talk are already set up).</P>
      <Pre>{`cp docker/.env.example docker/.env      # domain, secrets, the server's public IP
docker compose -f docker/compose.yml --env-file docker/.env up -d --build`}</Pre>
      <P>Open UDP 50000-50100 and TCP 7881 for call audio, and point your domain at the server. Updating is <C>git pull</C> then the same <C>up -d --build</C>. Details, backups and the local test agents: <C>docker/README.md</C> in the repository, <Link href="/docs/install#docker-compose" className="text-primary hover:underline">Installation</Link> and <Link href="/get-started" className="text-primary hover:underline">Get started</Link>. The rest of this page is the manual setup, without containers for the app.</P>

      <H2>Overview</H2>
      <Table head={['Process', 'Command', 'Listens on']} rows={[
        ['Web app', <C key="w">pnpm start -p 3200</C>, 'localhost:3200 (behind nginx)'],
        ['Worker', <C key="k">pnpm worker</C>, 'Nothing; it polls Postgres'],
        ['LiveKit', <C key="l">docker compose up -d livekit</C>, 'localhost:7880 signaling; UDP 50000-50100 and TCP 7881 media'],
        ['Postgres 16', 'System service or managed', '5432'],
      ]} />

      <H2>1. Build</H2>
      <Pre title="terminal">{`pnpm install --frozen-lockfile
pnpm db:migrate
pnpm build`}</Pre>
      <Note warn>The build writes to <C>.next</C>. Don’t build while a dev server is running from the same folder, and stop the web app before rebuilding. A build needs roughly 2 GB of free memory.</Note>

      <H2>2. Run under a process manager</H2>
      <H3>pm2</H3>
      <Pre title="terminal">{`pm2 start node_modules/next/dist/bin/next --name vats-web -- start -H localhost -p 3200
pm2 start pnpm --name vats-worker -- worker
pm2 save`}</Pre>
      <H3>systemd</H3>
      <Pre title="/etc/systemd/system/vats-worker.service">{`[Unit]
Description=VATS run worker
After=network.target postgresql.service docker.service

[Service]
WorkingDirectory=/opt/vats
ExecStart=/usr/bin/env pnpm worker
Restart=always
User=vats

[Install]
WantedBy=multi-user.target`}</Pre>
      <P>Make a matching <C>vats-web.service</C> with <C>ExecStart=/usr/bin/env node node_modules/next/dist/bin/next start -H localhost -p 3200</C>. Run the production build, not <C>pnpm dev</C>.</P>
      <Note warn>The web app serves what was built. After changing code or pulling a new version, run <C>pnpm build</C> again and restart the web app; changes to the worker need a worker restart. Changes to <C>.env</C> need both restarted.</Note>
      <Note>When the worker restarts, runs that were in progress are marked as error (“The worker restarted while this run was in progress”): their platform sessions are gone. Queued runs and rescores are picked up again. Restart the worker when nothing is running.</Note>

      <H2>3. nginx and HTTPS</H2>
      <P>nginx terminates TLS, proxies the app, and proxies LiveKit signaling at <C>/rtc</C> so browsers can listen to live runs and use Talk over the same domain. It also allows the microphone for the site, which Talk needs: if a header elsewhere (often a shared security snippet) sends <C>Permissions-Policy: microphone=()</C>, the browser blocks the microphone without asking.</P>
      <Pre title="/etc/nginx/sites-available/vats">{`server {
  server_name vats.example.com;
  listen 443 ssl;
  # ssl_certificate / ssl_certificate_key: e.g. from certbot

  # Talk to an agent uses the microphone on this site.
  add_header Permissions-Policy "microphone=(self)" always;

  # LiveKit signaling for live listening (media goes direct over UDP/TCP).
  location /rtc {
    proxy_pass http://localhost:7880;
    proxy_http_version 1.1;
    proxy_set_header Upgrade $http_upgrade;
    proxy_set_header Connection "upgrade";
    proxy_set_header Host $host;
    proxy_read_timeout 3600s;
  }

  location / {
    proxy_pass http://localhost:3200;
    proxy_http_version 1.1;
    proxy_set_header Upgrade $http_upgrade;
    proxy_set_header Connection "upgrade";
    proxy_set_header Host $host;
    proxy_set_header X-Real-IP $remote_addr;
    proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
    proxy_set_header X-Forwarded-Proto $scheme;
    proxy_read_timeout 1800s;   # API calls with "wait": true can take up to 30 minutes
    client_max_body_size 20m;
  }
}`}</Pre>
      <P>Then set <C>PUBLIC_URL=https://vats.example.com</C> in <C>.env</C> and restart both processes.</P>

      <H2>4. Firewall</H2>
      <Table head={['Port', 'Protocol', 'Why']} rows={[
        ['443 (and 80 for certificate renewal)', 'TCP', 'Web app, API, marker webhooks, /rtc signaling'],
        ['50000-50100', 'UDP', 'LiveKit media, for browsers listening live and Talk sessions'],
        ['7881', 'TCP', 'LiveKit media fallback when UDP is blocked'],
      ]} />
      <P>Keep 3200, 7880 and 5432 closed to the outside; they only need to be reachable locally. Set <C>LIVEKIT_NODE_IP</C> in <C>.env</C> to the server’s public IP and recreate the LiveKit container, so browsers get a reachable media address.</P>

      <H2>Sizing</H2>
      <UL items={[
        'Each live run holds two platform sessions, two LiveKit participants (each side’s copy, for listening) and voice-activity detection on two tracks, all in the worker process.',
        'The concurrency limit (Settings → Run defaults) caps runs at once; start at 4 and raise it while watching CPU.',
        'Settings → Room server → Rooms at the same time (default 10) caps open LiveKit rooms for runs and Talk sessions together.',
        'Recordings are 16 kHz mono per side plus a stereo mix: about 2 MB per side per minute, so roughly 8 MB for a one-minute call. Set retention to match your disk.',
      ]} />
    </>
  );
}
