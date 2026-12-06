# Voice Agent Test Engine — Phase 1 Spec

Date: 2026-12-03 · Status: draft for approval

## 1. Intent

Teams building voice agents need to know how an agent behaves in a real conversation before customers find out: how fast it answers, whether it talks over people, whether it does what it should, and whether it can be pushed off-script. This engine lets a user pick a **tester agent** (an "attacker" with a persona, behaviour and tools), a **test suite** (cases with intent and expected outcome), a **scoring sheet** (criteria, each with a rubric) and a **target agent**, then press **Run test**. We open a **session on each agent's platform**, connect the two sessions through a **LiveKit room we own**, let them talk, and measure and score everything: latency, speech and behaviour.

## 2. Decisions made by the user (fixed for Phase 1)

| # | Decision |
|---|---|
| D1 | **All agents live on remote platforms only**, both testers and targets. We create tester agents on the platforms through their APIs and fetch targets from the platforms. We never run an agent's brain or voice ourselves. |
| D2 | **Platforms: wherever voice agents live today.** **Vapi and Bolna are primary** and built first. Telnyx, LiveKit, Twilio (not sidelined), Retell, ElevenLabs and others follow through the same adapter layer, with custom agents where possible. |
| D3 | **No telephony.** No phone numbers, no SIP and no phone calls. For each run we create the room, then **start a session on each platform with a REST API call** and put both sessions in the room. A platform that can join a LiveKit room itself is given the room URL and a token. Otherwise its REST response gives a stream URL and our bridge carries it into the room. |
| D4 | **A LiveKit room that we own is the only meeting point.** Each session's audio is bridged into the room. We sit in the media path, record both sides, and **measure timing ourselves**, the same way for every platform. |
| D5 | **One tester agent per run, briefed at session start.** The tester receives **all** of the run's test cases (intent, expected outcome, details) and rotates through them in one conversation. Editing tests never requires editing the platform agent. |
| D6 | **Case boundaries:** the tester calls our webhook tools `start_case(case_id)` and `end_case(case_id)`. **Fallback:** when a marker is missing, the LLM judge splits the transcript afterwards. |
| D7 | **Our own native scorer = LLM + STT.** STT is **optional per scoring sheet**: the sheet's transcript source is either the platform's transcript or our STT on our recordings. **No TTS.** |
| D8 | **Two provider layers, both built like an earlier in-house project (`lib/providers`):** **LLM** uses every Vercel AI SDK provider (Azure OpenAI, OpenAI, Anthropic, Gemini, Bedrock, Ollama, OpenAI-compatible, and more). **STT** uses AI SDK transcription providers (OpenAI Whisper/gpt-4o-transcribe, Deepgram, AssemblyAI, ElevenLabs, Groq, Gladia, Rev.ai, Azure, and more). Both have encrypted keys, Test connection, and a provider picked per role or sheet. |
| D11 | **Stack (user-mandated):** Next.js + React web service, **shadcn/ui** components, **Mastra** for our agents (scorer, transcript splitter) and **observability** (traces of runs and judge calls), **LiveKit self-hosted in its own Docker image**. |
| D12 | **UI first:** the real Next.js + shadcn screens are built on sample data and approved before any backend is built. |
| D13 | **Everything is swappable.** Each kind of component sits behind one interface with a registry: platform connectors, LLM, STT (cloud now, **local later**, e.g. faster-whisper in its own container), VAD, the room/media server, recording storage, and notifications. Adding or swapping one = one adapter file + one registry entry, then it is configured in the UI. The core (runs, scoring, reports) never imports a vendor directly. |
| D14 | **Speaker attribution is by track, not diarisation.** Each side (tester, target) is its own LiveKit track. VAD and STT run per track, so every turn is labelled by its track. Diarisation is never needed. Echo or bleed of the other side into a track is detected by comparing the two tracks and ignored. |
| D9 | **Scoring sheet:** criteria with category, scope (turn, case or call), measured or LLM-judged, and weight, combined into a weighted overall score out of 100. **Every criterion has a rubric, measured ones included.** |
| D10 | **Runs can happen at the same time.** Each run gets its own room and its own pair of sessions. |

## 3. Goals, non-goals, anti-goals

**Goals (Phase 1)**
- Manage platform connections (credentials) for Vapi, Bolna, Telnyx, LiveKit and Twilio.
- Create and edit tester agents **on** a platform from our UI (persona, behaviour/system prompt, voice and model as the platform allows), with the case-marker tools attached automatically.
- Import or list target agents from every platform, and register custom targets.
- Author test suites, scoring sheets with rubrics, and AI provider configurations.
- Run tests end to end, several at once: create both sessions, bridge them into the room, record, measure, collect transcripts, segment by case, score, and report.
- A run report: overall score, per-case scores with judge evidence, measured timing per turn, a timeline, and per-side audio playback.

**Non-goals (Phase 1)**
- Telephony of any kind (D3), running agents ourselves (D1), TTS, and our own STT transcription (D7: designed for, switched off).
- Load testing, scheduled or CI runs, multi-tenant accounts and billing, run-to-run comparison dashboards.

**Anti-goals (failure even if it works)**
- Latency numbers taken from platform-reported timestamps instead of our own measurement (D4).
- A score with no rubric or no evidence behind it (D9).
- Per-vendor logic leaking out of the connector layer into the run, scoring or UI code.

## 4. Approaches considered (for connecting the agents)

| Approach | Trade-off | Outcome |
|---|---|---|
| **1. Sessions bridged into our LiveKit room.** One bridge per side opens the platform session and publishes and subscribes audio in our room. The observer records and times each side. | We write one session adapter per platform. LiveKit gives us the room, mixing, per-track audio and a single clock. | **Chosen** (D3, D4) |
| 2. Direct bridge without a room: pipe one session's audio straight into the other | Fewer parts, but no common place to observe, record or join live, and every pair of platforms is its own case | Rejected |
| 3. Phone calls or a conference bridge | Telephony is ruled out | Rejected (D3) |

## 5. Core concepts

- **Platform connection:** platform type plus encrypted credentials, with a Test connection button. Several per platform are allowed.
- **Agent:** a reference to an agent on a platform: `connection + remote agent id + role (tester | target)`, plus a cached snapshot of its remote config. A **custom** agent is a WebSocket audio endpoint that follows our documented contract (§8).
- **Test suite:** an ordered list of **cases**. Each case has an `id`, `title`, `intent`, `expected outcome`, `details` (persona facts, lines, attack prompts) and optional **case-specific criteria**.
- **Scoring sheet:** a reusable list of **criteria**: `name`, `category` (Latency, Speech, Behaviour, Outcome, Safety or user-defined), `scope` (turn | case | call), `kind` (measured | judged), `weight`, `rollup` (for turn scope: mean or worst), and a **rubric**:
  - **Measured rubric:** metric (§7) plus ordered bands that map values to levels.
  - **Judged rubric:** ordered levels, each with a description. The judge picks one and quotes evidence. Pass/fail is a two-level rubric.
  - "Expected outcome met" is a built-in per-case judged criterion in every sheet, with an editable weight.
- **Run:** tester + target + suite + sheet + judge model, frozen as a snapshot at start. Holds the recordings, timing events, transcripts, case segments, scores and status.

## 6. How a run works

1. **Prepare.** Snapshot the inputs. Build the **tester briefing**: all cases with ids, intents, expected outcomes and details, plus standing instructions: go through the cases in order, call `start_case`/`end_case` around each, stay in persona, and end the session after the last case.
2. **Open room.** Create LiveKit room `run-<id>`. Start the **observer** participant, which subscribes to both sides, records each to its own file, and runs voice-activity detection.
3. **Start target session.** The target's bridge creates a session on the target platform and joins the room as participant `target`. Audio flows both ways: the platform's audio goes into the room, and the room's tester audio goes to the platform.
4. **Start tester session.** The same happens for the tester, with the briefing injected through the platform's per-session overrides or variables, joining as participant `tester`.
5. **Converse.** The target speaks first, as an agent greeting a caller. The observer logs speech-start and speech-stop per side on the room clock. Case-marker webhooks are stamped on the same clock.
6. **End.** The run ends when the tester ends its session, after the last `end_case` plus a grace period, at a max duration, or on Stop. Both sessions are closed and the room is deleted.
7. **Collect** transcripts from the platform APIs (§9) and align them to the observer's speech segments.
8. **Segment** by markers, falling back to the judge's split (D6). Each segment is marked `marker` or `inferred`.
9. **Score** (§10) and **report.**

**Long suites:** if a suite is longer than a platform's session limit or the configured max, it is split into consecutive sessions, reported as one run. Within one session, a target that remembers earlier cases is accepted and noted in the report.

## 7. Measurements (taken in our room)

From the observer's per-side voice-activity segments on one clock:
- **Response latency (per turn):** from the end of the tester's speech to the start of the target's speech. p50/p90/max per case and per call.
- **Tester-side latency** is recorded for context but never scored against the target.
- **Long silences:** nobody speaks for longer than X seconds.
- **Overlaps:** the target talks over the tester, and the tester barges in. Also measured: how fast the target yields when barged in on.
- **Talk ratio, turn count, duration** per case and per call.
- **Transport label** per side (WebSocket or WebRTC), shown next to latency.

## 8. Platform session adapters

Each adapter implements: `listAgents`, `getAgent`, `createTester` / `updateTester` (tester platforms only), `openSession(agent, { briefing?, runId }) → audio in/out`, `closeSession`, and `fetchTranscript`. Rough routes are below. **The builder confirms each against the platform's current API**, as these are the starting points, not commitments.

| Platform | Tester? | Session route (no telephony) | Briefing injection | Transcript |
|---|---|---|---|---|
| Vapi | Yes | WebSocket transport call (raw PCM in/out), or a web call | `assistantOverrides` / `variableValues` | Call API |
| Bolna | Yes | Agent WebSocket session | Per-session context variables | Executions API |
| Telnyx | Yes | AI Assistant WebRTC/WebSocket session | Dynamic variables | Conversations API |
| LiveKit | Target only (agents are user-deployed code) | Same project: dispatch the agent straight into our room. Other project: create a room there, dispatch, and our bridge joins both rooms | — | Agent output if exposed; otherwise our STT later |
| Twilio | Target in Phase 1; tester if its agent product allows per-session instructions | WebRTC client session to the Twilio-hosted agent (Voice SDK, ConversationRelay or AI Assistants). No number involved | — | Twilio APIs |
| Custom | Target | Our documented WebSocket audio contract (PCM 16 kHz mono, JSON control messages) | Optional `start` message with a briefing | Sent by the endpoint, or our STT later |

The bridge converts each platform's audio format to the room's format and back. Case-marker tools are attached to the tester as webhook tools carrying the run id.

**Reachability:** the platforms must reach our webhook endpoint (public URL or tunnel). Nothing else needs to be public: our bridges open outbound connections.

## 9. Transcripts

- Source is chosen **per scoring sheet** (D7): **platform transcript** (prefer the tester's platform, use the target's when it's richer) or **our STT** (a chosen STT provider transcribes each side's recording, which gives exact per-side turns).
- Align turns to the observer's speech segments, so each turn has room-clock times.
- If there's no transcript, judged criteria are "not scored" and the reason is shown. Measured criteria still score.
- If the platform has no transcript and the sheet uses platform transcripts, the report offers "Re-score with our STT".

## 10. Scoring

- **Measured:** compute the metric for the scope, then look up its rubric band to get a level.
- **Judged:** one judge call per (case, criterion), and one per call for call-scope criteria. For turn-scope judged criteria, one call per case rates every turn, and the criterion's `rollup` (mean by default, worst for Safety) gives the case level. Output is structured: `level`, `evidence quotes`, `reasoning`, `confidence`.
- **Math:** criterion score = level ÷ max level. Case score = weighted average of that case's criteria. Overall = weighted average of all criteria, 0–100. A criterion that can't be scored is excluded, the weights are re-normalised, and the report flags it.
- Inferred case boundaries are marked in the report.

## 11. AI providers (D8)

Port the provider layer of an earlier in-house project (catalogue, encrypted configs, Test connection, resolution: picked config → highest-priority enabled → environment variable). Roles: `judge` (scoring and transcript splitting, run as Mastra agents) and `stt` (transcribing recordings when the sheet asks for it). The STT catalogue mirrors the LLM catalogue's shape.

## 12. Screens

Built as a clickable UI preview on sample data (this repository, Next.js + shadcn).

- **Test:** Overview dashboard (KPIs with week-on-week change, score and latency by target with version markers, runs and spend per day, targets table, weakest criteria, open regressions, recent runs, system health) · Run test · Runs (search, filters, paging, pick two to compare) · Run detail: live view, scoring, failed, stopped, and the report (score, criteria, radar against the previous run, 8 measurement tiles, then tabs: Cases with judge evidence, Turns, Latency, Timeline, Speech, Audio & network, Target tools, Cost, Traces, Inputs) · Batches (one suite across many targets, repeats, parallelism) · Compare runs · Regressions (open, acknowledged, resolved; alert rules) · Insights (persona × target matrix, platform split, hardest cases, score stability, judge confidence, human review queue).
- **Library:** Agents (summary; per-tester performance: marker compliance, cases completed, persona adherence, toughness, problems)  · Target dashboard (trends, case-by-run heatmap, stability, versions with config diffs, runs, config snapshot) · Test suites (results per case: category, tags, measured difficulty, pass and break rate, spread, trend, judge confidence) · Scoring sheets (analytics: fail rate, spread, judge repeat spread and confidence; rubric editor).
- **Observe:** Traces (Mastra scorer traces with span waterfall, inputs and outputs) · LiveKit rooms (container health, live rooms and participants, 24-hour load).
- **Settings:** Platforms (per connection: session start and room-join time, open sessions vs limit, API latency and errors, rate limit, minutes, spend, transcript lag, recent API problems) · Scorer models (usage, cost, p50/p95, errors, STT word error rate, judge agreement) · Scorer models (LLM and STT) · Settings (workspace, run defaults, API keys, webhooks, LiveKit, recordings and retention, security) · Login · 404 · loading states · command palette (⌘K) · notifications.

**Data points per run:** score and per-criterion scores; latency p50, p90 and max, time to first word, barge-in yield, per-turn latency and distribution; talk-overs, silences, talk ratio, words per minute, average and longest turn, filler words, interruptions; loudness, peak, clipping, signal to noise, noise floor; round-trip time, jitter, packet loss and bitrate per bridge; target tool calls; judge flags; cost by item; trace tokens and cost; target version.

## 13. Builder's calls already made (by Claude, not the user)

- **Users:** a single team, self-hosted, single workspace with an optional app password (like `cq`).
- **Stack details** (on top of D11): TypeScript, Postgres + Kysely, Vercel AI SDK (as in `cq`), `livekit-server-sdk` and `@livekit/rtc-node` for the room, bridges and observer. LiveKit runs as a separate `livekit/livekit-server` container in docker compose.
- **Recording:** the observer writes per-side audio itself. No LiveKit Egress in Phase 1.
- **Workers:** bridges and the observer run in a run-worker process separate from the web server, so a busy run doesn't stall the UI.
- **Phase 1 platform order:** Vapi → Bolna (primary), then Telnyx → LiveKit → Twilio → Custom → others.
- Turn-scope judged rollup, LiveKit as target-only, and the cross-project LiveKit route, as described above.

## 14. Left to the builder

- Exact per-platform session APIs, payloads and audio formats.
- Voice-activity detection method and thresholds, as long as it is the same for both sides.
- Schema, job runner, live-view transport (SSE or WebSocket).
- Default rubric bands and the default scoring sheet.
- Grace periods, max duration defaults and retries.
