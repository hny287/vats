import { sql, type Kysely } from 'kysely';

// Viewers (read-only users) and scheduled runs.
export async function up(db: Kysely<unknown>) {
  await sql`alter table users drop constraint if exists users_role_check`.execute(db);
  await sql`alter table users add constraint users_role_check check (role in ('admin','member','viewer'))`.execute(db);
  await db.schema.createTable('schedules')
    .addColumn('id', 'text', (c) => c.primaryKey().defaultTo(sql`gen_random_uuid()::text`))
    .addColumn('name', 'text', (c) => c.notNull())
    .addColumn('tester_id', 'text', (c) => c.notNull().references('agents.id').onDelete('cascade'))
    .addColumn('target_ids', sql`text[]`, (c) => c.notNull())
    .addColumn('suite_id', 'text', (c) => c.notNull().references('suites.id').onDelete('cascade'))
    .addColumn('sheet_id', 'text', (c) => c.notNull().references('scoring_sheets.id').onDelete('cascade'))
    .addColumn('repeat', 'integer', (c) => c.notNull().defaultTo(1))
    .addColumn('concurrency', 'integer', (c) => c.notNull().defaultTo(2))
    .addColumn('every', 'text', (c) => c.notNull().check(sql`every in ('hourly','daily','weekly')`))
    .addColumn('at_minute', 'integer', (c) => c.notNull().defaultTo(0))   // minutes after midnight UTC (daily/weekly), or past the hour (hourly)
    .addColumn('days', sql`integer[]`, (c) => c.notNull().defaultTo(sql`'{1,2,3,4,5}'`)) // weekly: 0 = Sunday … 6
    .addColumn('enabled', 'boolean', (c) => c.notNull().defaultTo(true))
    .addColumn('next_run_at', 'timestamptz')
    .addColumn('last_run_at', 'timestamptz')
    .addColumn('last_batch_id', 'text', (c) => c.references('batches.id').onDelete('set null'))
    .addColumn('created_by', 'text', (c) => c.references('users.id').onDelete('set null'))
    .addColumn('created_at', 'timestamptz', (c) => c.notNull().defaultTo(sql`now()`))
    .execute();
}
export async function down(db: Kysely<unknown>) {
  await db.schema.dropTable('schedules').execute();
  await sql`alter table users drop constraint if exists users_role_check`.execute(db);
  await sql`alter table users add constraint users_role_check check (role in ('admin','member'))`.execute(db);
}
