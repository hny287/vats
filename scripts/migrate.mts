import { promises as fs } from 'node:fs';
import path from 'node:path';
import { Kysely, PostgresDialect } from 'kysely';
import { FileMigrationProvider, Migrator } from 'kysely/migration';
import { Pool } from 'pg';

const cmd = process.argv[2] ?? 'latest';
const db = new Kysely<unknown>({ dialect: new PostgresDialect({ pool: new Pool({ connectionString: process.env.DATABASE_URL }) }) });
const migrator = new Migrator({ db, provider: new FileMigrationProvider({ fs, path, migrationFolder: path.join(import.meta.dirname, '../db/migrations') }) });

const { error, results } = cmd === 'down' ? await migrator.migrateDown() : await migrator.migrateToLatest();
for (const r of results ?? []) console.log(`${r.status === 'Success' ? 'ok ' : 'ERR'} ${r.direction} ${r.migrationName}`);
if (!results?.length) console.log('nothing to do');
await db.destroy();
if (error) { console.error(error); process.exit(1); }
