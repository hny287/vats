# syntax=docker/dockerfile:1
# One image for the web app, the worker and migrations (they share the code; only the command differs).
# Build from the repository root:  docker compose -f docker/compose.yml build

FROM node:22-bookworm-slim AS base
# No usage reporting from any library (VATS sends nothing except to the services you connect).
ENV PNPM_HOME=/pnpm PATH=/pnpm:$PATH NEXT_TELEMETRY_DISABLED=1 MASTRA_TELEMETRY_DISABLED=1 BETTER_AUTH_TELEMETRY=0
RUN corepack enable && corepack prepare pnpm@11.6.0 --activate
WORKDIR /app

FROM base AS deps
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY patches ./patches
RUN --mount=type=cache,id=pnpm-store,target=/pnpm/store pnpm install --frozen-lockfile

FROM deps AS build
COPY . .
# `next build` loads server modules, which check these are set. Placeholders, used only during the build.
RUN DATABASE_URL=postgres://build:build@127.0.0.1:5432/build \
    APP_SECRET=build-time-placeholder-not-a-secret-000000 \
    PUBLIC_URL=http://localhost \
    pnpm build

FROM base AS runtime
ENV NODE_ENV=production
COPY --from=build --chown=node:node /app /app
# Recordings live here (a volume shared by the web app and the worker).
RUN mkdir -p /app/data/recordings && chown -R node:node /app/data
USER node
EXPOSE 3000
# Web app by default; the worker and migrations override the command in compose.yml.
CMD ["node_modules/.bin/next", "start", "-H", "0.0.0.0", "-p", "3000"]
