import { sql, type Kysely } from 'kysely';

/** Talk: a person talks to one agent from the browser, through its own LiveKit room (agent page → Talk). */
export async function up(db: Kysely<unknown>) {
  await sql`create table talk_sessions (
    id uuid primary key default gen_random_uuid(),
    agent_id text not null references agents (id) on delete cascade,
    started_by text,
    status text not null default 'queued' check (status in ('queued', 'connecting', 'live', 'ended', 'error')),
    room text not null default '',
    remote_session_id text,
    transcript jsonb not null default '[]',
    end_reason text,
    error text,
    cost numeric,
    stop_requested_at timestamptz,
    created_at timestamptz not null default now(),
    started_at timestamptz,
    ended_at timestamptz
  )`.execute(db);
  await sql`create index talk_sessions_agent_idx on talk_sessions (agent_id, created_at desc)`.execute(db);
}

export async function down(db: Kysely<unknown>) {
  await sql`drop table if exists talk_sessions`.execute(db);
}
