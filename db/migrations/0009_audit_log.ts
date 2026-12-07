import { sql, type Kysely } from 'kysely';

/** Who changed what: people, roles, keys, settings, connections, runs. Written by lib/server/audit.ts. */
export async function up(db: Kysely<unknown>) {
  await sql`create table audit_log (
    id bigserial primary key,
    at timestamptz not null default now(),
    actor_id text,
    actor text not null,
    action text not null,
    target text not null,
    ip text
  )`.execute(db);
  await sql`create index audit_log_at_idx on audit_log (at desc)`.execute(db);
}

export async function down(db: Kysely<unknown>) {
  await sql`drop table if exists audit_log`.execute(db);
}
