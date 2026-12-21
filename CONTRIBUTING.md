# Contributing to VATS

Thanks for helping. VATS tests voice agents by having a tester agent call your agent, measuring the audio and scoring each case. Bug reports, connector work, docs fixes and ideas are all welcome.

- **Found a bug or have an idea?** [Open an issue](https://github.com/hny287/vats/issues/new/choose). The templates ask for what we need.
- **Found a security problem?** Don't open a public issue. See [Reporting security issues](#reporting-security-issues).
- **Want to write code?** For anything bigger than a small fix, open an issue first so we can agree on the approach.

## Ground rules

These are part of what VATS is. Pull requests that break them won't be merged.

1. **Nothing leaves the user's server** except to services the user connects with their own keys. No telemetry, analytics, tracking pixels, phone-home or third-party scripts, fonts or CDNs on the website.
2. **Nothing hardcoded that belongs to the user.** Labels, explanations and thresholds in reports come from the user's scoring sheet and rubrics, not from strings in the code.
3. **Costs come from APIs**: the platforms' own billing data and the user's token prices. Never estimates presented as facts.
4. **Be honest about connector status.** A connector is "Available" only after it has run end to end against a real account. Otherwise it's Beta, In development or Coming soon, in `lib/mock.ts` and the docs.
5. **No secrets in the repo, issues or PRs.** That includes API keys, `.env` files, real customer transcripts and recordings.

## Set up a development environment

Requirements: Node.js 22, pnpm 11, PostgreSQL 16 and Docker (for LiveKit).

```bash
git clone https://github.com/hny287/vats.git && cd vats
pnpm install

psql -c "CREATE ROLE vats LOGIN PASSWORD 'choose-a-password';"
psql -c "CREATE DATABASE vats OWNER vats;"
cp .env.example .env          # fill it in
pnpm db:migrate

docker compose --env-file .env up -d livekit
pnpm dev                      # web app on http://localhost:3000
pnpm worker                   # run worker, in a second terminal
```

No voice platform account? `pnpm test:agents` starts two local agents that speak prerecorded clips, and `pnpm smoke` queues a two-case run against them. That's the quickest way to exercise the whole pipeline.

`pnpm db:seed` loads sample data for development. It refuses to run once real data exists.

## Before you open a pull request

```bash
npx tsc --noEmit -p .     # types must pass
pnpm lint
pnpm build                # the full app
pnpm build:site           # the website and docs on their own
```

Then run the self-checks that cover what you changed (each is a small script that fails loudly):

```bash
pnpm tsx test/measure.check.mts      # also: alerts, assist, audio, bolna, greets, permissions,
                                     # schedule, splitter, stt, target-brief, webrtc, ws-session
```

If you changed run behaviour, do a real run: `pnpm test:agents` plus `pnpm smoke`, or a run against your own platform account. Say which in the PR.

## Where things live

```
app/(site)/          public website and docs (/docs)
app/(app)/           the product UI, signed in
app/api/             REST API, case-marker webhook, live listening, recordings
lib/adapters/platform/   one connector per voice platform
lib/engine/          audio format and voice activity detection
lib/server/          database, auth, vault, notifications, storage, LLM selection
worker/              run execution: rooms, bridges, measurement, scoring, judge
db/migrations/       Kysely migrations
test/                self-checks and local test agents
```

### Naming rule for app routes

Application route files are named `page.app.tsx`, `layout.app.tsx`, `route.app.ts`, and the middleware is `middleware.app.ts`. That suffix keeps them out of the website-only builds (`SITE_ONLY=1`, and the static GitHub Pages export).

- **A new app page or API route** must use the `.app.tsx` / `.app.ts` suffix. A plain `page.tsx` under `app/(app)` would be built into the public website.
- **A new website or docs page** uses the plain `page.tsx` under `app/(site)`.

### Adding a docs page

1. Create `app/(site)/docs/<slug>/page.tsx` with `export const metadata = pageMeta('/docs/<slug>');`.
2. Add it to the `DOCS` sidebar list in `components/site/docs.tsx`.
3. Add its title and description to `SITE_PAGES` in `lib/seo.ts`. The build fails if a docs page has no entry, so the sitemap and `/llms.txt` never miss a page.

On the website, use `<Link>` for internal links, not `<a href="/…">`. Plain anchors break under the `/vats` base path on GitHub Pages. Never write a real domain, IP address or key in site copy: use `localhost`, `vats.example.com` or `<your-server-public-ip>`.

### Adding a voice platform

A connector is one file in `lib/adapters/platform/` implementing `PlatformAdapter` (`types.ts`): `test`, `listAgents`, `getAgent` and `openSession`, plus optionally tester creation, voices, models, transcripts and cost. Register it with one line in `lib/adapters/platform/index.ts`, add its credential fields to the platform list, and give it an honest status in `lib/mock.ts`.

Audio crosses the interface as PCM16 mono 16 kHz in 20 ms frames. `vapi.ts` is the most complete example, and `custom.ts` shows the WebSocket protocol. See `/docs/extending` and `/docs/custom-agent` on a running VATS.

### Changing the database

Add a migration in `db/migrations/` with both `up` and `down`, run `pnpm db:migrate`, then `pnpm db:types` to regenerate `lib/server/db-types.ts`. Commit the migration and the regenerated types together.

## Pull requests

- **One change per PR.** Keep refactors separate from behaviour changes.
- **Commit messages:** a short imperative subject ("Fix silence counting for target-only gaps"). Add a body when the reason isn't obvious.
- **In the description:** what changed, why, how you tested it, and screenshots for UI changes.
- **Update the docs** under `app/(site)/docs` and the README when behaviour, configuration or connector status changes.

## Releases

Maintainers release by merging a version bump into `main`:

1. Bump `version` in `package.json`.
2. Add a `## v1.2.3 · date` section at the top of `CHANGELOG.md`: what's new, fixed and improved, and how to upgrade. It becomes the release notes.
3. Update the README's What's new section to the new version.

`.github/workflows/release.yml` then tags the merge commit and publishes the GitHub release. It refuses if the README doesn't mention the version (the run fails with a clear message), uses GitHub's generated notes if the changelog has no section for it, and does nothing if the version is already released.

By contributing, you agree that your contributions are licensed under the [GNU General Public License v3.0](LICENSE), the same license as VATS.

## Reporting security issues

Please don't report vulnerabilities in public issues. Use GitHub's private reporting instead: [Report a vulnerability](https://github.com/hny287/vats/security/advisories/new). Include the version, what an attacker could do, and steps to reproduce.
