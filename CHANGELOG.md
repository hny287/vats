# Changelog

Every release of VATS. The section for a version becomes its GitHub release notes: merging a version bump into `main` publishes the release (`.github/workflows/release.yml`).

## v0.2.0 · 2026-12-21

One call per case, reliable parallel calls, and fuller traces.

### New
- One call per case: on Run test, choose one call for the whole suite or one call per case, several at once. Set calls at once, max minutes per call and repeats before it starts. Results come together in a batch with the average score, Stop all calls and one notification. These calls stay out of regression alerts.
- Report a bug, in the app's account menu and the site footer. It opens the GitHub bug form with the version (and the run) filled in.
- `pnpm vats:upgrade`: a one-command upgrade for from-source installs. It waits for calls to finish and puts the previous build back if the build fails.
- Releases are published automatically from `CHANGELOG.md` when a version bump reaches `main`.

### Fixed
- Calls no longer fail when several run at once.
- A call that a platform refuses for being at its limit of calls at once waits and retries, instead of failing.
- Run summaries are no longer lost when the model lists one point too many.
- A call that fails before reaching any case is no longer scored.
- A call no longer ends after the last listed case while others are still to come.
- Vapi testers can be created and updated again.

### Improved
- Traces shows run summary and case splitter calls, with their errors.
- Run test says when the tester and target share a platform, so each call uses two of its calls.

### Upgrading
`git pull`, then `docker compose -f docker/compose.yml --env-file docker/.env up -d --build`. From source: `pnpm vats:upgrade`. Either way runs `pnpm install`, which applies a new patch to the LiveKit client. No database migrations.

## v0.1.1 · 2026-12-08

Fixes for multi-case runs, sign-in behind a proxy, and a public website.

### Fixed
- The tester no longer goes silent when it moves to the next case. It's told to stay one caller and adapt cases that name someone else (for example, "my friend wants to ask too"), to let your agent finish its turn, and to never go quiet. Each marker reply now tells it what to do next and which cases are left.
- Signed-out visitors are sent to your own sign-in page behind a reverse proxy, instead of localhost.
- Static website builds can no longer overwrite a deployed app.

### Improved
- Reports explain why a run ended before every case was reached, e.g. "The tester started c2 but never spoke after it."
- "Draft with AI" for suites writes every case for the same caller in one call.

### New
- Public website and docs on GitHub Pages: https://hny287.github.io/vats/
- `STATIC=1` with `SITE_ONLY=1` exports the site as plain files for any static host.
- Contributing guide, issue templates (bug, feature, platform) and a pull request template.
- README with an icon, badges and screenshots; site favicon.

### Upgrading
`git pull`, then rebuild: `docker compose -f docker/compose.yml --env-file docker/.env up -d --build`. No database migrations.



## v0.1.0 · 2026-12-08

First release of VATS, the Voice Agent Test Simulator: open-source, self-hosted testing for voice AI agents.

A tester agent calls your agent on its own platform. VATS records both sides in a LiveKit room it controls, measures every turn, interruption and silence from the audio, and an LLM judge scores each test case against your rubric. Everything stays on your server.

### Install

```bash
git clone https://github.com/hny287/vats.git
cd vats
cp docker/.env.example docker/.env   # set your domain, three secrets and the server's public IP
docker compose -f docker/compose.yml --env-file docker/.env up -d --build
```

Or paste the install prompt from the README (Documentation → Install with an AI coding agent) into Claude Code, Cursor or Codex. Full guide: `/get-started` and `/docs/install` on any running VATS.

### What's in it

**Testing**
- Tester agents as characters (persona, tonality, behaviour, patience, voice), created on your own platform account or drafted with AI
- Test suites and scoring sheets, both draftable with AI
- One call per run covers every case; the tester is briefed on all cases, waits for the greeting and keeps the call open until it's done
- Optional brief about the target for the tester: nothing, opening line and role, or full configuration
- Talk to any agent from the browser before a run

**Measurement and scoring**
- Latency, interruptions and silences measured from the audio, per case
- Rubric-based scoring with weights; the judge records why it picked each level, and criteria it couldn't assess are marked "not tested"
- Cases the call never reached score 0; rescoring keeps the original timings
- Run summary, zero-score highlighting, waveforms with case markers, transcripts, recordings and a Meta tab (tester brief, rescores)
- Run cost from the platforms' own APIs

**Platforms**
- Vapi: available
- Your own agent over WebSocket: available
- Bolna: beta (voice, transcript and cost)
- ElevenLabs Agents, Retell, Telnyx, LiveKit Agents: in development
- Pipecat, Twilio: coming soon

**Running it**
- Sign-in with Better Auth: email and password, two-factor (TOTP), Google and Microsoft, password reset
- Custom roles with per-resource permissions, scoped API keys, audit log
- Settings for security, scoring, cost, run defaults, notifications, retention, storage and the LiveKit room limit
- REST API, signed webhooks, Slack and email notifications, schedules
- Docker Compose stack: Postgres, migrations, web, worker, LiveKit and Caddy with automatic HTTPS
- `SITE_ONLY=1` builds just the public website and docs

### Privacy

VATS sends nothing to its authors or anyone else: no telemetry, no analytics, no account. Usage reporting in Next.js, Mastra and Better Auth is switched off in the code. The only outbound connections are to the services you connect with your own keys.

### Known limitations

- ElevenLabs Agents, Telnyx, Retell and LiveKit Agents haven't been run against real accounts yet. Bolna is untested as a tester and has no case markers, so its runs rely on the AI splitter.
- A target that hangs up early ends the run; remaining cases count as not reached.

Licensed under GPL-3.0.
