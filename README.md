<div align="center">

<img src=".github/assets/icon.svg" alt="VATS" width="96" height="96">

# VATS

### Voice Agent Test Simulator

**Let a voice agent test your voice agent.**<br>
A tester agent calls yours, works through your test cases out loud, and VATS scores every turn.

<a href="https://github.com/hny287/vats/releases"><img alt="Release" src="https://img.shields.io/github/v/release/hny287/vats?label=release&color=0f62fe"></a> <a href="LICENSE"><img alt="License: GPL-3.0" src="https://img.shields.io/badge/license-GPL--3.0-0f62fe"></a> <a href="#quick-start"><img alt="Self-hosted" src="https://img.shields.io/badge/self--hosted-Docker%20Compose-2496ED?logo=docker&logoColor=white"></a> <a href="#privacy-and-security"><img alt="Telemetry: none" src="https://img.shields.io/badge/telemetry-none-24a148"></a> <a href="https://nextjs.org"><img alt="Next.js 15" src="https://img.shields.io/badge/Next.js-15-000000?logo=nextdotjs&logoColor=white"></a> <a href="https://www.postgresql.org"><img alt="PostgreSQL 16" src="https://img.shields.io/badge/PostgreSQL-16-4169E1?logo=postgresql&logoColor=white"></a> <a href="https://livekit.io"><img alt="LiveKit" src="https://img.shields.io/badge/LiveKit-WebRTC-1f1f1f?logo=livekit&logoColor=white"></a> <a href="#contributing"><img alt="PRs welcome" src="https://img.shields.io/badge/PRs-welcome-08bdba"></a>

[Website](https://hny287.github.io/vats/) · [Quick start](#quick-start) · [Features](#features) · [Platforms](#platforms) · [Docs](#documentation) · [API](#api) · [Releases](https://github.com/hny287/vats/releases)

<img src=".github/assets/banner.png" alt="VATS: test your voice agents the way callers use them" width="820">

</div>

## Contents

- [What's new](#whats-new)
- [Why VATS](#why-vats)
- [How it works](#how-it-works)
- [Features](#features)
- [Platforms](#platforms)
- [Quick start](#quick-start)
- [Configuration](#configuration)
- [API](#api)
- [Documentation](#documentation)
- [Privacy and security](#privacy-and-security)
- [Contributing](#contributing)
- [Known limitations](#known-limitations)
- [License](#license)

## What's new

**v0.3.1** (December 2026): the Agents page no longer crashes on testers imported from Vapi, and a Vapi tester that goes silent on its turn is asked to answer instead of the call dying.

**v0.3.0** (December 2026)

- **Two agents, one line.** VATS connects the agents directly, like a phone line, instead of through a LiveKit room: faster turns, full 16 kHz audio, and latency measured within about 30–80 ms.
- **Reports that explain.** Vapi's own per-reply timing beside VATS's measurement, a turn-taking panel (pauses, cut-ins, restarts), and a summary that says which side caused a problem.
- **Phone-line audio** (8 kHz, Vapi for now), smarter testers on Vapi, and fixes for crackling audio and inflated latency.

**v0.2.0**

- **One call per case.** Run the suite as one call, or give every case its own call, several at once, with calls at once, max minutes per call and repeats set before it starts. Results come together in a batch with the average score.
- **Reliable parallel calls.** Calls no longer fail when several run at once, and a call the platform refuses for being at its limit waits and retries.
- **Fuller traces**, a **Report a bug** link in the app and on the site, and a one-command upgrade: `pnpm vats:upgrade`.

Every change, and how to upgrade: [CHANGELOG.md](CHANGELOG.md) · [Releases](https://github.com/hny287/vats/releases)

## Why VATS

Text evals can't hear what breaks a voice call: slow answers, talking over the caller, long silences, an agent that forgets the policy halfway through. VATS tests voice agents the way callers use them, over audio, and turns each call into a score you can argue with.

- **Your agents stay where they are.** VATS opens a session on each agent's own platform. No re-hosting, no phone numbers, no SIP.
- **Measured, not guessed.** Latency, talk-overs and silences come from the recorded audio of each side.
- **Judged against your rubric.** An LLM of your choice scores each case, quotes its evidence, and a person can override it.
- **Yours, end to end.** Open source and self-hosted. Your keys, your data, no telemetry.

## How it works

<img src=".github/assets/home.png" alt="An example run: tester and agent waveforms with case markers, gaps and a talk-over" width="100%">

VATS puts a **tester agent** (a caller with a persona) and **your agent** on a call with each other, has them work through your test cases out loud, and scores every call on latency, speech and behaviour.

```
tester platform ⇄ session ⇄ bridge "tester" ┐
                                              ├─ LiveKit room run-<id> ── observer: record + VAD per track
target platform ⇄ session ⇄ bridge "target" ┘                              └─ measure → judge → report
```

1. **Connect:** add a platform key. VATS lists the agents already on that account.
2. **Brief:** pick or create a tester character, a test suite and a scoring sheet. The tester gets every case at call time.
3. **Converse:** VATS connects the two agents like a phone line and they talk. Listen in live if you like.
4. **Score:** measured criteria come from the audio, judged ones from your LLM. One report per run, with a summary of what to improve.

<img src=".github/assets/system-map.png" alt="System map: Caddy, web app, worker, Postgres, LiveKit and recordings on your server; voice platforms, AI models, notifications and S3 outside" width="100%">

## Features

<img src=".github/assets/report.png" alt="Example report: weighted criteria with rubric levels and the judge's evidence" width="100%">

- **Two agents, one line.** VATS opens a session on each agent's platform through its API and connects the two itself: each side's audio goes to the other at real-time speed, like a phone line, with no extra hop. A LiveKit room (`run-<id>`) on your server carries each call for Listen live. Runs share nothing, so they can run concurrently. Settings → Room server → "Rooms at the same time" (default 10) caps how many rooms are open at once; runs and Talk sessions wait for a free room.
- **Measured from the audio.** Each side is recorded on its own track, as the other agent heard it. Voice activity detection (Silero or energy) gives turn latency (p50, p90, max), talk-overs, long silences, barge-in yield and time to first word. Only the target's silences count (slow to answer or pausing mid-turn), not the tester's thinking time. No diarisation needed. Latency is measured within about 30–80 ms of the agents' true reply times; on Vapi the report shows Vapi's own per-reply timing beside it (hearing, end of turn, model, voice).
- **Turn-taking.** For each side: pauses inside its own answer, cut-ins (over the other side or into its pauses) and restarted sentences, each with its time and words.
- **A whole suite in one call.** The tester is briefed with every test case at call time and marks each one with `start_case` / `end_case` tool calls (silent on Vapi). It keeps the call open until every case is covered and leaves agreeing or confirming for last. If a tester can't call tools, an LLM splits the transcript into cases afterwards. The tester never says it is a test, on purpose: that would change the target's behaviour and defeat prompt-injection cases.
- **One call per case.** Run test → Call setup: run the suite as one call, or give every case its own call and room, several at once. Set calls at once, max minutes per call and repeats before it starts; the page shows which limit holds calls back. The calls are grouped in a batch with one row per case, the average score, Stop all calls and one notification, and they stay out of regression alerts.
- **Incomplete runs.** If the call ends before every case is reached, the missing cases score 0 ("Not reached") and the run shows "Incomplete · N of M cases".
- **Tester brief.** Per run, choose what the tester is told about the target: nothing, its opening line and role (default), or its full configuration (adds the target's own instructions, which weakens policy and prompt-leak cases). The choice is frozen with the run and shown in the report's Meta tab.
- **Scoring sheets with rubrics.** Every criterion is measured or judged, scoped per turn, case or call, weighted, and has a rubric, measured ones included. The weighted result is a score out of 100.
- **LLM judge.** A Mastra agent on the model you choose picks a rubric level per criterion, quotes evidence and gives a confidence. It can answer "not tested" when a case doesn't exercise a criterion; that criterion is left out of the score. Judgements below the review threshold (Settings → Scoring, default 60%) go to a review queue; overrides re-score the run with the reviewer's note. Rescoring keeps the run's status and times and is logged in the report's Meta tab.
- **Run summary.** Each report opens with an AI-written summary: an overview, a criteria table, what went well and wrong (and which side caused it), and improvements for the agent with priority and the cases they come from, based on the measurements, the turn-taking facts and the platform's own timing. It is rewritten after each run and rescore, and can be regenerated.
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

### Docker Compose (recommended)

Everything in containers (Postgres, migrations, web app, worker, LiveKit and Caddy for HTTPS) on one network:

```bash
git clone https://github.com/hny287/vats.git && cd vats
cp docker/.env.example docker/.env      # set your domain, three secrets and the server's public IP
docker compose -f docker/compose.yml --env-file docker/.env up -d --build
```

Open `https://<your domain>` and create the admin account (the first user becomes admin). Then connect a platform, pick a tester and a target, write a suite and a scoring sheet, add a judge model, and press **Run**. See [docker/README.md](docker/README.md) for every option.

### With your AI coding agent

<details>
<summary>Paste this prompt into Claude Code, Cursor, Codex or any coding agent that can run commands on your server.</summary>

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

</details>

### From source

Requirements: Node.js 22, pnpm, PostgreSQL 16, Docker (for LiveKit only).

```bash
git clone https://github.com/hny287/vats.git && cd vats
pnpm install

# database
psql -c "CREATE ROLE vats LOGIN PASSWORD 'choose-a-password';"
psql -c "CREATE DATABASE vats OWNER vats;"

# configuration
cp .env.example .env          # fill in the values in Configuration below
pnpm db:migrate

# LiveKit (on a server, set LIVEKIT_NODE_IP in .env to its public IP first)
docker compose --env-file .env up -d livekit

# run (two terminals)
pnpm dev                      # web app on http://localhost:3000
pnpm worker                   # run worker
```

> [!TIP]
> No platform account yet? `pnpm test:agents` starts two local agents that speak prerecorded clips, and `pnpm smoke` queues a two-case run against them.

### Production without Docker

Build with `pnpm build`, run `next start` (e.g. `pnpm start -p 3200`) and `pnpm worker` under pm2 or systemd, and put nginx with HTTPS in front. Proxy `/rtc` to LiveKit for live listening and Talk, open UDP 50000-50100 and TCP 7881, and allow long requests (`proxy_read_timeout 1800s`) for API calls that wait for a run. Talk needs the microphone: if nginx sets a `Permissions-Policy` header, it must include `microphone=(self)`. Full guide: `/docs/deploy` on a running instance.

After a code change, rebuild and restart the web app; worker changes need a worker restart.

To upgrade: `pnpm vats:upgrade` (pulls, installs, migrates, rebuilds and restarts the pm2 processes, and won't run during a call). With Docker Compose: `git pull`, then `docker compose -f docker/compose.yml --env-file docker/.env up -d --build`.

## Configuration

<details>
<summary>Environment variables</summary>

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

</details>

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

## Documentation

Every running VATS serves the full documentation at `/docs`, and a machine-readable index at `/llms.txt` for AI assistants. On GitHub, each page links to its source.

<details>
<summary>All documentation pages</summary>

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

</details>

## Privacy and security

> [!IMPORTANT]
> **Your data stays on your server.** VATS sends nothing to its authors or to anyone else: no telemetry, no analytics, no phone-home, no account or licence check. The usage reporting that Next.js, Mastra and Better Auth do by default is switched off in code (`lib/server/db.ts`). VATS only connects to the services you add, with your keys (voice platforms, judge model, speech-to-text, notifications, S3), plus Let's Encrypt when you use the bundled Caddy. Use a local judge (Ollama, vLLM) to keep transcripts on your network too.

Sign-in uses Better Auth: email and password (Argon2id hashes), two-factor (authenticator app and backup codes), password reset by email, and optional Google or Microsoft sign-in for existing users. Settings → Security can require two-factor and sets session length and lockout after failed attempts.

Roles are Admin, Member, Viewer and any custom roles made in Settings → Team. Each role is a set of resource:action permissions (`lib/permissions.ts`), and pages, server actions and API routes check the exact permission. The audit log (Settings → Audit log) records who changed what, plus sign-ins and failed sign-ins.

Platform, model and storage keys are encrypted at rest with a key derived from `APP_SECRET`. API keys are stored as SHA-256 hashes (Better Auth api-key plugin), carry their own permissions, can expire and are revocable. Webhooks are signed with HMAC-SHA256 (`X-VATS-Signature: sha256=<hmac>`). Marker and listen tokens are issued per run.

## Contributing

Issues and pull requests are welcome. Read [CONTRIBUTING.md](CONTRIBUTING.md) first: it covers the dev setup, checks to run, the ground rules (nothing leaves the user's server, nothing hardcoded) and how to add a platform. Then [open an issue](https://github.com/hny287/vats/issues/new/choose) or a pull request.

### Adding a platform

A platform connector is one file in `lib/adapters/platform/` implementing `PlatformAdapter` (`test`, `listAgents`, `getAgent`, `openSession`, and optionally tester creation, voices, models and transcripts), plus one line in `lib/adapters/platform/index.ts` and its credential fields in the platform list. Audio crosses the interface as PCM16 mono 16 kHz in 20 ms frames. See `/docs/extending`, and `/docs/custom-agent` for the WebSocket protocol if you'd rather not write a connector.

### Project layout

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

### Scripts

| Command | Does |
|---|---|
| `pnpm dev` / `pnpm build` / `pnpm start` | Web app (development, build, production) |
| `pnpm worker` | Run worker |
| `pnpm db:migrate` / `pnpm db:down` | Apply / roll back migrations (`db/migrations`) |
| `pnpm db:types` | Regenerate `lib/server/db-types.ts` after a migration |
| `pnpm vats:upgrade [--force]` | Upgrade a from-source install under pm2: pull, install, migrate, build, restart |
| `pnpm user:add <email> "<name>" [role]` | Add a user (password asked at a hidden prompt). Role: `admin` (default), `member`, `viewer` or a custom role id |
| `pnpm test:agents` / `pnpm smoke [sheetId]` | Local test agents and an end-to-end run |
| `pnpm tsx test/<name>.check.mts` | Focused self-checks: `alerts`, `assist`, `audio`, `call-plan`, `bolna`, `greets`, `measure`, `permissions`, `schedule`, `splitter`, `stt`, `target-brief`, `webrtc`, `ws-session` |
| `pnpm db:seed` | Sample data for development only; refuses once real data exists |

### Website only

`pnpm build:site` (or `SITE_ONLY=1 next build`) builds just the public website and documentation, with no database, secrets or application: every app page and API route returns 404. It builds into `.next-site/`, so it never overwrites the application build. Serve it with `pnpm start:site`.

Add `STATIC=1` to export plain files for static hosting instead, with `BASE_PATH` for a sub-path and `PUBLIC_URL` set to the full address. That is how [the public site](https://hny287.github.io/vats/) is published to GitHub Pages on every push to `main` (`.github/workflows/pages.yml`).

### Releases

The version lives in `package.json`. To release, bump it, add a section for it at the top of [CHANGELOG.md](CHANGELOG.md) (`## v1.2.3 · date`) and update [What's new](#whats-new). When that reaches `main`, `.github/workflows/release.yml` tags it and publishes the GitHub release with the changelog section as its notes. It refuses if the README doesn't mention the new version, and does nothing when the version already has a release.

Application route files (and the middleware) are named `page.app.tsx`, `route.app.ts`, `middleware.app.ts` and so on; that suffix is what keeps them out of these builds, so new app routes need it too.

## Known limitations

- ElevenLabs Agents, Telnyx, Retell and LiveKit Agents haven't been run against real accounts yet. Bolna is untested as a tester.
- Bolna has no case markers; its runs rely on the AI splitter.
- A target that hangs up after one scenario ends the run early. The remaining cases count as not reached (by design: one run is one call). Run such targets with one call per case.
- With the tester and the target on the same platform, each call uses two of that platform's concurrent calls. A call the platform refuses for being at its limit waits and tries again every 20 s, for up to 10 minutes; keeping Calls at once within your plan's limit avoids the wait.
- Talk shows no transcript for Bolna yet: Bolna sends none during the call.
- Storage, notifications and the room server are fixed implementations, not swappable adapters yet.

## License

VATS is licensed under the [GNU General Public License v3.0](LICENSE).
