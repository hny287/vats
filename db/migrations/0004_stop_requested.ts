import type { Kysely } from 'kysely';

// Stop is a request: the worker ends the sessions, scores what was recorded, then sets status 'stopped'.
export async function up(db: Kysely<unknown>) {
  await db.schema.alterTable('runs').addColumn('stop_requested_at', 'timestamptz').execute();
}
export async function down(db: Kysely<unknown>) {
  await db.schema.alterTable('runs').dropColumn('stop_requested_at').execute();
}
