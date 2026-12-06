import { Kysely, PostgresDialect } from 'kysely';
import { Pool } from 'pg';
import type { DB } from './db-types';

const url = process.env.DATABASE_URL;
if (!url) throw new Error('DATABASE_URL is not set (see .env.example).');

const g = globalThis as unknown as { __vatsDb?: Kysely<DB> };
export const db = g.__vatsDb ?? new Kysely<DB>({ dialect: new PostgresDialect({ pool: new Pool({ connectionString: url, max: 10 }) }) });
if (process.env.NODE_ENV !== 'production') g.__vatsDb = db;
