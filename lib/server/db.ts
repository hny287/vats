// VATS sends nothing anywhere except to the services you connect. Libraries that report usage by default are switched
// off here, in the module every server process loads first: Mastra (PostHog events), Better Auth, Next.js.
process.env.MASTRA_TELEMETRY_DISABLED ??= '1';
process.env.BETTER_AUTH_TELEMETRY ??= '0';
process.env.NEXT_TELEMETRY_DISABLED ??= '1';

import { Kysely, PostgresDialect } from 'kysely';
import { Pool } from 'pg';
import type { DB } from './db-types';

const url = process.env.DATABASE_URL;
if (!url) throw new Error('DATABASE_URL is not set (see .env.example).');

const g = globalThis as unknown as { __vatsDb?: Kysely<DB> };
export const db = g.__vatsDb ?? new Kysely<DB>({ dialect: new PostgresDialect({ pool: new Pool({ connectionString: url, max: 10 }) }) });
if (process.env.NODE_ENV !== 'production') g.__vatsDb = db;
