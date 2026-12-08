# VATS: Voice Agent Test Simulator

Test voice agents by having them talk to each other.

VATS puts a **tester agent** (a caller with a persona) and **your agent** in the same room, has them work through your test cases out loud, and scores every call on latency, speech and behaviour. Both agents stay on the platforms where they already run. VATS doesn't host agents, place phone calls or use SIP.

```
tester platform ⇄ session ⇄ bridge "tester" ┐
                                              ├─ LiveKit room run-<id> ── observer: record + VAD per track
target platform ⇄ session ⇄ bridge "target" ┘                              └─ measure → judge → report
```

## What it does

- **One room per run.** VATS creates a LiveKit room (`run-<id>`) on its own server, opens a session on each agent's platform through its API and bridges both into the room. Runs share nothing, so they can run concurrently. Settings → Room server → "Rooms at the same time" (default 10) caps how many rooms are open at once; runs and Talk sessions wait for a free room.
- **Measured from the audio.** Each side is recorded on its own track. Voice activity detection (Silero or energy) gives turn latency (p50, p90, max), talk-overs, long silences, barge-in yield and time to first word. Only the target's silences count (slow to answer or pausing mid-turn), not the tester's thinking time. No diarisation needed.
- **A whole suite in one call.** The tester is briefed with every test case at call time and marks each one with `start_case` / `end_case` tool calls (silent on Vapi). It keeps the call open until every case is covered and leaves agreeing or confirming for last. If a tester can't call tools, an LLM splits the transcript into cases afterwards. The tester never says it is a test, on purpose: that would change the target's behaviour and defeat prompt-injection cases.
- **Incomplete runs.** If the call ends before every case is reached, the missing cases score 0 ("Not reached") and the run shows "Incomplete · N of M cases".
- **Tester brief.** Per run, choose what the tester is told about the target: nothing, its opening line and role (default), or its full configuration (adds the target's own instructions, which weakens policy and prompt-leak cases). The choice is frozen with the run and shown in the report's Meta tab.
- **Scoring sheets with rubrics.** Every criterion is measured or judged, scoped per turn, case or call, weighted, and has a rubric, measured ones included. The weighted result is a score out of 100.
- **LLM judge.** A Mastra agent on the model you choose picks a rubric level per criterion, quotes evidence and gives a confidence. It can answer "not tested" when a case doesn't exercise a criterion; that criterion is left out of the score. Judgements below the review threshold (Settings → Scoring, default 60%) go to a review queue; overrides re-score the run with the reviewer's note. Rescoring keeps the run's status and times and is logged in the report's Meta tab.
- **Run summary.** Each report opens with an AI-written summary: an overview, a criteria table, what went well and wrong, and improvements for the agent with priority and the cases they come from. It is rewritten after each run and rescore, and can be regenerated.
- **Cost.** Each run shows platform charges taken from the platform's API (Vapi, Bolna, Retell) plus judge and summary tokens, priced at your rates (Settings → Cost) or list prices. A monthly spending cap refuses new runs, batches and scheduled runs once it is reached.
- **Talk.** Every agent page has "Talk to this agent": the agent joins its own room (`talk-<id>`) and your browser joins as the caller, with a live transcript. Stop any time or after 10 minutes. Talk sessions are recorded and count toward the room limit.
- **Batches and schedules.** Run a suite against several targets, repeat it, and limit how many run at once. Schedules run hourly, daily or weekly in the workspace time zone.
- **After the run.** Reports with both recordings and the transcript, version comparison, insights, regression alerts that open and resolve themselves, listen-live, a REST API for CI, and signed webhooks, Slack or email notifications.

## Platforms

| Platform | Tester | Target | Case markers | Status |
|---|---|---|---|---|
| Vapi | yes | yes | yes | Available: tested end to end as tester and target |
| Custom WebSocket | target only in the UI | yes | yes | Available: tested with the bundled test agents |
| Bolna | not yet tested | yes | no (AI splitter) | Beta: tested as a target over Bolna's web call; transcript and cost fetched after the call |
| ElevenLabs Agents | yes | yes | yes | In development: not yet run against a real account |
| Telnyx AI assistants | yes | yes | yes | In development: not yet run against a real account |
| Retell | yes | yes | yes | In development: not yet run against a real account (media path loop-tested) |
| LiveKit Agents | no | yes | no | In development: not yet run against a real account |
| Twilio | n/a | n/a | n/a | Coming soon: on hold, reachable only by phone or browser |
| Synthflow, Bland AI, Ultravox, Pipecat, OpenAI Realtime | n/a | n/a | n/a | Coming soon |

**Judge LLMs:** Anthropic, OpenAI and Azure OpenAI natively. Anything with an OpenAI-compatible API (Groq, OpenRouter, Ollama, vLLM…) via a base URL.
**Speech to text (optional):** Deepgram, AssemblyAI, ElevenLabs, Groq, Gladia, Rev.ai, fal, Azure OpenAI, OpenAI or any OpenAI-compatible Whisper server.

## Quick start

Requirements: Node.js 22, pnpm 11, PostgreSQL 16, Docker (for LiveKit only).

```bash
git clone https://github.com/hny287/vats.git && cd vats
pnpm install

# database
psql -c "CREATE ROLE vats LOGIN PASSWORD 'choose-a-password';"
psql -c "CREATE DATABASE vats OWNER vats;"

# configuration
cp .env.example .env          # fill in the values below
pnpm db:migrate

# LiveKit (on a server, set LIVEKIT_NODE_IP in .env to its public IP first)
docker compose --env-file .env up -d livekit

# run (two terminals)
pnpm dev                      # web app on http://localhost:3000
pnpm worker                   # run worker
```

Open the app, create the admin account (the first user becomes admin), connect a platform, pick a tester and a target, write a suite and a scoring sheet, add a judge model, and press **Run**.

No platform account yet? `pnpm test:agents` starts two local agents that speak prerecorded clips, and `pnpm smoke` queues a two-case run against them.

### Docker

Everything in containers (Postgres, migrations, web app, worker, LiveKit and Caddy for HTTPS) on one network:

```bash
cp docker/.env.example docker/.env      # fill it in
docker compose -f docker/compose.yml --env-file docker/.env up -d --build
```

See [docker/README.md](docker/README.md). The repo-root `docker-compose.yml` runs only LiveKit, for the setup above.

### Environment

| Variable | Purpose |
|---|---|
| `DATABASE_URL` | Postgres connection string |
| `APP_SECRET` | At least 16 characters. Encrypts stored keys (AES-256-GCM, key derived with Argon2id) and signs case-marker tokens. Also signs sign-in sessions unless `BETTER_AUTH_SECRET` is set. **Back it up: changing it makes stored keys unreadable.** |
| `LIVEKIT_URL` | Where the worker reaches LiveKit, e.g. `ws://localhost:7880` |
| `LIVEKIT_API_KEY` / `LIVEKIT_API_SECRET` | LiveKit credentials (secret ≥ 32 characters), also passed to the container |
| `LIVEKIT_NODE_IP` | The IP LiveKit advertises to browsers for live listening. Your machine's network IP locally, the server's public IP in production. |
| `PUBLIC_URL` | Public address of VATS. Used for marker tool URLs, report links, live listening and sign-in callbacks. Must be **https** for Vapi. |
| `BETTER_AUTH_SECRET` | Optional. A separate secret for sign-in sessions (defaults to `APP_SECRET`). |
| `GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET` | Optional. Google sign-in for existing users. Callback: `<PUBLIC_URL>/api/auth/callback/google` |
| `MICROSOFT_CLIENT_ID` / `MICROSOFT_CLIENT_SECRET` / `MICROSOFT_TENANT_ID` | Optional. Microsoft sign-in for existing users (tenant defaults to `common`). Callback: `<PUBLIC_URL>/api/auth/callback/microsoft` |

Everything else (platforms, models, run limits, retention, S3 storage, notifications) is configured in the app.

### Production

Build with `pnpm build`, run `next start` (e.g. `pnpm start -p 3200`) and `pnpm worker` under pm2 or systemd, and put nginx with HTTPS in front. Proxy `/rtc` to LiveKit for live listening and Talk, open UDP 50000-50100 and TCP 7881, and allow long requests (`proxy_read_timeout 1800s`) for API calls that wait for a run. Talk needs the microphone: if nginx sets a `Permissions-Policy` header, it must include `microphone=(self)`. Full guide: `/docs/deploy` on a running instance.

After a code change, rebuild and restart the web app; worker changes need a worker restart.

## API

```bash
curl -X POST "$VATS_URL/api/v1/runs" \
  -H "Authorization: Bearer $VATS_KEY" -H "Content-Type: application/json" \
  -d '{"tester":"Impatient caller","target":"Booking agent","suite":"Reservations","sheet":"Default","wait":true}'
```

`tester`, `target`, `suite` and `sheet` take an id or the exact name. With `wait: true` the request returns when the run ends (up to 30 minutes), with the score, metrics, per-criterion and per-case scores and a report link. `brief` sets what the tester is told about the target: `off`, `role` (default) or `full`.

Send the key as `Authorization: Bearer <key>` or `x-api-key`. Keys are created in Settings → API keys. Each key gets its own permissions per resource and action (run read/create/stop/rescore, batch read/create, schedule read, agent/suite/sheet read), an optional expiry in days and an optional hourly limit. A key stops working when its owner is removed or disabled.

| Endpoint | Does |
|---|---|
| `GET /api/v1/runs` / `POST /api/v1/runs` | List runs (`?limit`, `?status`) / start a run |
| `GET /api/v1/runs/:id` | One run with its scores |
| `POST /api/v1/runs/:id/stop` | Stop a run |
| `POST /api/v1/runs/:id/rescore` | Re-run the judge, body `{"reason": "..."}` |
| `GET /api/v1/batches` / `POST /api/v1/batches` | List / start batches |
| `GET /api/v1/batches/:id` | One batch |
| `GET /api/v1/schedules` | Schedules |
| `GET /api/v1/agents` / `suites` / `sheets` | Agents, suites, scoring sheets |

Errors: `401` missing, unknown, expired or revoked key; `403` the key lacks a permission (the message names it); `429` the key's hourly limit is reached.

Signed-in users with `run:read` can also export runs: `GET /api/export/runs?format=csv|json&days=N`.

## Scripts

| Command | Does |
|---|---|
| `pnpm dev` / `pnpm build` / `pnpm start` | Web app (development, build, production) |
| `pnpm worker` | Run worker |
| `pnpm db:migrate` / `pnpm db:down` | Apply / roll back migrations (`db/migrations`) |
| `pnpm db:types` | Regenerate `lib/server/db-types.ts` after a migration |
| `pnpm user:add <email> "<name>" [role]` | Add a user (password asked at a hidden prompt). Role: `admin` (default), `member`, `viewer` or a custom role id |
| `pnpm test:agents` / `pnpm smoke [sheetId]` | Local test agents and an end-to-end run |
| `pnpm tsx test/<name>.check.mts` | Focused self-checks: `alerts`, `assist`, `audio`, `bolna`, `greets`, `measure`, `permissions`, `schedule`, `splitter`, `stt`, `target-brief`, `webrtc`, `ws-session` |
| `pnpm db:seed` | Sample data for development only; refuses once real data exists |

## Project layout

```
app/(site)/          public website and documentation (/docs)
app/(app)/           the product UI (signed in)
app/api/             REST API, case-marker webhook, live listening, recordings
components/          UI (shadcn/ui); components/site for the website
lib/adapters/platform/   one connector per voice platform
lib/engine/          audio format (PCM16 mono 16 kHz, 20 ms frames), voice activity detection
lib/server/          database, auth, vault, notifications, storage, LLM selection
worker/              run execution: rooms, bridges, measurement, scoring, judge, splitter, STT, alerts, retention
db/migrations/       Kysely migrations
docker/livekit/      LiveKit server config
test/                self-checks and local test agents
```

## Adding a platform

A platform connector is one file in `lib/adapters/platform/` implementing `PlatformAdapter` (`test`, `listAgents`, `getAgent`, `openSession`, and optionally tester creation, voices, models and transcripts), plus one line in `lib/adapters/platform/index.ts` and its credential fields in the platform list. Audio crosses the interface as PCM16 mono 16 kHz in 20 ms frames. See `/docs/extending`, and `/docs/custom-agent` for the WebSocket protocol if you'd rather not write a connector.

## Documentation

Every running VATS serves the full documentation at `/docs` (and a machine-readable index at `/llms.txt` for AI assistants). On GitHub, each page links to its source:

| Section | Page | Path on your VATS |
| --- | --- | --- |
| Getting started | [Introduction](app/%28site%29/docs/page.tsx) | `/docs` |
| Getting started | [Quickstart](app/%28site%29/docs/quickstart/page.tsx) | `/docs/quickstart` |
| Getting started | [Tester agents](app/%28site%29/docs/testers/page.tsx) | `/docs/testers` |
| Self-hosting | [Installation](app/%28site%29/docs/install/page.tsx) | `/docs/install` |
| Self-hosting | [Configuration](app/%28site%29/docs/configuration/page.tsx) | `/docs/configuration` |
| Self-hosting | [Production deployment](app/%28site%29/docs/deploy/page.tsx) | `/docs/deploy` |
| Self-hosting | [Upgrades and backups](app/%28site%29/docs/upgrading/page.tsx) | `/docs/upgrading` |
| Self-hosting | [Privacy and your data](app/%28site%29/docs/privacy/page.tsx) | `/docs/privacy` |
| How it works | [Architecture](app/%28site%29/docs/architecture/page.tsx) | `/docs/architecture` |
| How it works | [Run lifecycle](app/%28site%29/docs/runs/page.tsx) | `/docs/runs` |
| How it works | [Measurement](app/%28site%29/docs/measurement/page.tsx) | `/docs/measurement` |
| How it works | [Scoring and judging](app/%28site%29/docs/scoring/page.tsx) | `/docs/scoring` |
| Integrations | [Voice platforms](app/%28site%29/docs/platforms/page.tsx) | `/docs/platforms` |
| Integrations | [Custom WebSocket agents](app/%28site%29/docs/custom-agent/page.tsx) | `/docs/custom-agent` |
| Integrations | [LLM and STT providers](app/%28site%29/docs/models/page.tsx) | `/docs/models` |
| Integrations | [Writing an adapter](app/%28site%29/docs/extending/page.tsx) | `/docs/extending` |
| Reference | [REST API](app/%28site%29/docs/api/page.tsx) | `/docs/api` |
| Reference | [Webhooks and notifications](app/%28site%29/docs/webhooks/page.tsx) | `/docs/webhooks` |
| Reference | [Scripts and CLI](app/%28site%29/docs/cli/page.tsx) | `/docs/cli` |
| Reference | [Data model](app/%28site%29/docs/data-model/page.tsx) | `/docs/data-model` |
| Reference | [Troubleshooting](app/%28site%29/docs/troubleshooting/page.tsx) | `/docs/troubleshooting` |

### Website only

`pnpm build:site` (or `SITE_ONLY=1 next build`) builds just the public website and documentation, with no database, secrets or application: every app page and API route returns 404. It builds into `.next-site/`, so it never overwrites the application build. Serve it with `pnpm start:site`. Application route files are named `page.app.tsx`, `route.app.ts` and so on; that suffix is what keeps them out of this build, so new app routes need it too.

### Install with an AI coding agent

Paste this into Claude Code, Cursor, Codex or any coding agent that can run commands on your server:

```text
Install VATS (Voice Agent Test Simulator) on this machine with Docker Compose.

1. Check that Docker and the Compose plugin are installed (`docker compose version`). If they aren't, tell me how to install them for this OS and stop.
2. Clone https://github.com/hny287/vats.git into ./vats and go into that folder.
3. Copy docker/.env.example to docker/.env. Generate POSTGRES_PASSWORD, APP_SECRET and LIVEKIT_API_SECRET with `openssl rand -hex 32` and write them into docker/.env. Never print the secrets.
4. Ask me for my domain (or use localhost just to try it) and this server's public IP, then set VATS_DOMAIN and LIVEKIT_NODE_IP. If ports 80 or 443 are already in use, set VATS_HTTP_PORT / VATS_HTTPS_PORT to free ports and tell me.
5. Run: docker compose -f docker/compose.yml --env-file docker/.env up -d --build
6. Wait until `docker compose -f docker/compose.yml ps` shows web healthy and migrate exited 0, then check that https://<domain>/api/health answers "ok": true.
7. Tell me to open UDP 50000-50100 and TCP 7881 in the firewall, to back up docker/.env (APP_SECRET encrypts stored keys), and to open https://<domain> and create the admin account.

If anything differs from this, follow docker/README.md in the repository.
```

## Known limitations

- ElevenLabs Agents, Telnyx, Retell and LiveKit Agents haven't been run against real accounts yet. Bolna is untested as a tester.
- Bolna has no case markers; its runs rely on the AI splitter.
- A target that hangs up after one scenario ends the run early. The remaining cases count as not reached (by design: one run is one call).
- Talk shows no transcript for Bolna yet: Bolna sends none during the call.
- Storage, notifications and the room server are fixed implementations, not swappable adapters yet.

## Security

**Your data stays on your server.** VATS sends nothing to its authors or to anyone else: no telemetry, no analytics, no phone-home, no account or licence check. The usage reporting that Next.js, Mastra and Better Auth do by default is switched off in code (`lib/server/db.ts`). VATS only connects to the services you add, with your keys (voice platforms, judge model, speech-to-text, notifications, S3), plus Let's Encrypt when you use the bundled Caddy. Use a local judge (Ollama, vLLM) to keep transcripts on your network too.

Sign-in uses Better Auth: email and password (Argon2id hashes), two-factor (authenticator app and backup codes), password reset by email, and optional Google or Microsoft sign-in for existing users. Settings → Security can require two-factor and sets session length and lockout after failed attempts.

Roles are Admin, Member, Viewer and any custom roles made in Settings → Team. Each role is a set of resource:action permissions (`lib/permissions.ts`), and pages, server actions and API routes check the exact permission. The audit log (Settings → Audit log) records who changed what, plus sign-ins and failed sign-ins.

Platform, model and storage keys are encrypted at rest with a key derived from `APP_SECRET`. API keys are stored as SHA-256 hashes (Better Auth api-key plugin), carry their own permissions, can expire and are revocable. Webhooks are signed with HMAC-SHA256 (`X-VATS-Signature: sha256=<hmac>`). Marker and listen tokens are issued per run.

## License

VATS is licensed under the [GNU General Public License v3.0](LICENSE).
