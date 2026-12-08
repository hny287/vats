## What and why

<!-- What does this change, and why? Link the issue: Fixes #123 -->

## How I tested it

- [ ] `npx tsc --noEmit -p .` and `pnpm lint` pass
- [ ] `pnpm build` and `pnpm build:site` pass
- [ ] Relevant self-checks (`pnpm tsx test/<name>.check.mts`): <!-- which -->
- [ ] A real run, if run behaviour changed: <!-- test agents + smoke, or which platform -->

## Checklist

- [ ] New app routes use the `.app.tsx` / `.app.ts` suffix
- [ ] Docs and README updated if behaviour, configuration or connector status changed
- [ ] Nothing new is sent off the user's server except to services they connect with their own keys
- [ ] No keys, `.env` files, real transcripts or recordings in the diff

<!-- Screenshots for UI changes -->
