# VATS: Voice Agent Test Simulator

Test voice agents by having them talk to each other.

VATS puts a **tester agent** (a caller with a persona) and **your agent** in the same room, has them work through your test cases out loud, and scores every call on latency, speech and behaviour. Both agents stay on the platforms where they already run. VATS doesn't host agents, place phone calls or use SIP.

```
tester platform ⇄ session ⇄ bridge "tester" ┐
                                              ├─ LiveKit room vats-<run> ─ observer: record + VAD per track
target platform ⇄ session ⇄ bridge "target" ┘                              └─ measure → judge → report
```

## What it does

- **One room per run.** VATS creates a LiveKit room on its own server, opens a session on each agent's platform through its API and bridges both into the room. Runs share nothing, so they can run concurrently.
- **Measured from the audio.** Each side is recorded on its own track. Voice activity detection (Silero or energy) gives turn latency (p50, p90, max), talk-overs, silences, barge-in yield and time to first word. No diarisation needed.
- **A whole suite in one call.** The tester is briefed with every test case at call time and marks each one with `start_case` / `end_case` tool calls. If a tester can't call tools, an LLM splits the transcript into cases afterwards.
- **Scoring sheets with rubrics.** Every criterion is measured or judged, scoped per turn, case or call, weighted, and has a rubric, measured ones included. The weighted result is a score out of 100.
- **LLM judge.** A Mastra agent on the model you choose picks a rubric level per criterion, quotes evidence and gives a confidence. Low-confidence judgements go to a review queue; overrides re-score the run with the reviewer's note.
- **After the run.** Reports with both recordings and the transcript, version comparison, insights, regression alerts that open and resolve themselves, batches, listen-live, a REST API for CI, and signed webhooks, Slack or email notifications.

## Platforms

| Platform | Tester | Target | Case markers | Status |
|---|---|---|---|---|
| Vapi | yes | yes | yes | tested against a real account |
| Bolna | yes | yes | no (AI splitter) | built from API docs, not yet run against a real account |
| ElevenLabs Agents | yes | yes | yes | not yet run against a real account |
| Telnyx AI assistants | yes | yes | yes | not yet run against a real account |
| Retell | yes | yes | yes | not yet run against a real account (media path loop-tested) |
| LiveKit Agents | no | yes | no | not yet run against a real account |
| Custom WebSocket | target only in the UI | yes | yes | tested with the bundled test agents |
| Twilio | n/a | n/a | n/a | not supported: reachable only by phone or browser |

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
pnpm dev                      # web app on http://127.0.0.1:3000
pnpm worker                   # run worker
```

Open the app, create the admin account (the first user becomes admin), connect a platform, pick a tester and a target, write a suite and a scoring sheet, add a judge model, and press **Run**.

No platform account yet? `pnpm test:agents` starts two local agents that speak prerecorded clips, and `pnpm smoke` queues a two-case run against them.

### Environment

| Variable | Purpose |
|---|---|
| `DATABASE_URL` | Postgres connection string |
| `APP_SECRET` | Signs sessions and marker tokens; encrypts stored keys (AES-256-GCM, key derived with Argon2id). **Back it up: changing it makes stored keys unreadable.** |
| `LIVEKIT_URL` | Where the worker reaches LiveKit, e.g. `ws://127.0.0.1:7880` |
| `LIVEKIT_API_KEY` / `LIVEKIT_API_SECRET` | LiveKit credentials (secret ≥ 32 characters), also passed to the container |
| `LIVEKIT_NODE_IP` | The IP LiveKit advertises to browsers for live listening. `127.0.0.1` locally, the server's public IP in production. |
| `PUBLIC_URL` | Public address of VATS. Used for marker tool URLs, report links and live listening. Must be **https** for Vapi. |

Everything else (platforms, models, run limits, retention, S3 storage, notifications) is configured in the app.

### Production

Build with `pnpm build`, run `next start` and `pnpm worker` under pm2 or systemd, and put nginx with HTTPS in front. Proxy `/rtc` to LiveKit for live listening, open UDP 50000-50100 and TCP 7881, and allow long requests (`proxy_read_timeout 1800s`) for API calls that wait for a run. Full guide: `/docs/deploy` on a running instance.

## API

```bash
curl -X POST "$VATS_URL/api/v1/runs" \
  -H "Authorization: Bearer $VATS_KEY" -H "Content-Type: application/json" \
  -d '{"tester":"Impatient caller","target":"Booking agent","suite":"Reservations","sheet":"Default","wait":true}'
```

`tester`, `target`, `suite` and `sheet` take an id or the exact name. With `wait: true` the request returns when the run ends (up to 30 minutes), with the score, metrics, per-criterion and per-case scores and a report link. Also `GET /api/v1/runs` and `GET /api/v1/runs/:id`. Keys are created in Settings → API keys (`runs:read` or `runs:write`).

## Scripts

| Command | Does |
|---|---|
| `pnpm dev` / `pnpm build` / `pnpm start` | Web app (development, build, production) |
| `pnpm worker` | Run worker |
| `pnpm db:migrate` / `pnpm db:down` | Apply / roll back migrations (`db/migrations`) |
| `pnpm db:types` | Regenerate `lib/server/db-types.ts` after a migration |
| `pnpm user:add <email> "<name>" [admin\|member]` | Add a user (password asked at a hidden prompt) |
| `pnpm test:agents` / `pnpm smoke [sheetId]` | Local test agents and an end-to-end run |
| `pnpm tsx test/<name>.check.mts` | Focused self-checks (measurement, alerts, audio, splitter, STT, sessions) |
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

A running instance serves full documentation at `/docs`: installation, configuration, production deployment, upgrades and backups, architecture, run lifecycle, measurement, scoring, every platform, providers, writing adapters, the REST API, webhooks, CLI, data model and troubleshooting.

## Known limitations

- Most connectors haven't been run against real accounts yet (see the table above).
- Bolna and LiveKit Agents testers can't send case markers; those runs rely on the AI splitter.
- Storage, notifications and the room server are fixed implementations, not swappable adapters yet.
- There is no single container image for the web app and worker yet.

## Security

Passwords are Argon2id hashes. Platform, model and storage keys are encrypted at rest with a key derived from `APP_SECRET`. API keys are stored as SHA-256 hashes and are scoped and revocable. Webhooks are signed (`X-VATS-Signature: sha256=<hmac>`). Marker and listen tokens are issued per run.

## License

VATS is licensed under the [GNU General Public License v3.0](LICENSE).
