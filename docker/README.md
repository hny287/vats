# VATS with Docker Compose

`docker/compose.yml` builds VATS and runs everything it needs on one private network:

| Service | What it is | Reachable from outside |
|---|---|---|
| `postgres` | PostgreSQL 16 (volume `pgdata`) | no |
| `migrate` | Applies database migrations, then exits; the app waits for it | no |
| `web` | The web app (`next start`) | `localhost:3000` only (for your own proxy) |
| `worker` | Runs calls, scoring, schedules, notifications, retention | no |
| `livekit` | LiveKit server, one room per run or Talk session | UDP 50000-50100, TCP 7881 (call audio) |
| `caddy` | HTTPS in front of `web`, and `/rtc` → LiveKit (live listening, Talk) | 80, 443 |
| `test-agents` | Two local voice agents to try VATS without a platform account (profile `test`) | no |

`web` and `worker` share the `recordings` volume. One image (`vats:latest`, built from `docker/Dockerfile`) serves `web`, `worker`, `migrate` and `test-agents`.

## Start

```bash
cp docker/.env.example docker/.env      # set VATS_DOMAIN, the secrets and LIVEKIT_NODE_IP
docker compose -f docker/compose.yml --env-file docker/.env up -d --build
```

Then open `https://<VATS_DOMAIN>` and create the admin account (the first user becomes admin).

- **Domain:** point its DNS at the server first; Caddy gets the certificate on the first request. `VATS_DOMAIN=localhost` serves `https://localhost` with a local certificate.
- **`LIVEKIT_NODE_IP`:** the server's public IP. Browsers and the worker send call audio to it, so open UDP 50000-50100 and TCP 7881 in the firewall.
- **Secrets:** `openssl rand -hex 32` for `APP_SECRET`, `POSTGRES_PASSWORD` and `LIVEKIT_API_SECRET`. Back up `APP_SECRET`: changing it makes stored platform and model keys unreadable.
- **Already running nginx or another proxy on 80/443?** Set `VATS_HTTP_PORT` / `VATS_HTTPS_PORT` to free ports, or skip Caddy (`up -d postgres migrate web worker livekit`) and proxy your domain to `localhost:3000`, with `/rtc` to LiveKit and `Permissions-Policy: microphone=(self)` (see `docker/caddy/Caddyfile` for what it needs to do).

## Everyday commands

```bash
C="docker compose -f docker/compose.yml --env-file docker/.env"
$C ps                                  # status
$C logs -f worker                      # worker log (also: web, livekit, caddy)
$C up -d --build                       # update after a git pull: rebuild, migrate, restart
$C exec web node_modules/.bin/tsx scripts/user-add.mts you@example.com "Your Name" admin
$C down                                # stop (data stays in the volumes)
```

Backups: `$C exec postgres pg_dump -U vats vats > vats.sql`, plus the `recordings` volume and `docker/.env`.

## Try it without a platform account

```bash
$C --profile test up -d test-agents
$C exec -e TEST_AGENTS_HOST=test-agents worker node_modules/.bin/tsx scripts/smoke.mts
```

That queues a two-case run between the local test agents (no API keys or judge model needed); open **Runs** to watch it.
