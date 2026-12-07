import { sql, type Kysely } from 'kysely';

/**
 * Better Auth (authentication) + custom roles (authorisation).
 * Schema from Better Auth 1.7.29's getMigrations for lib/server/better-auth.ts, plus:
 *  - roles: admin-made roles (built-in admin/member/viewer live in code, lib/permissions.ts); users.role holds either.
 *  - auth_throttle: failed sign-in counter that survives restarts (Better Auth does not rate-limit server-side calls).
 *  - data: every user's Argon2id hash becomes their credential account (passwords keep working); active API keys move
 *    to Better Auth's apikey table with the same SHA-256, re-encoded hex → base64url, so existing keys keep working.
 * users.password_hash, users.session_version and api_keys stay (no longer read) so this can be rolled back.
 */
export async function up(db: Kysely<unknown>) {
  await sql`alter table users drop constraint if exists users_role_check`.execute(db);
  await sql`alter table users alter column password_hash drop not null`.execute(db);
  await sql`alter table users add column email_verified boolean default false not null`.execute(db);
  await sql`alter table users add column image text`.execute(db);
  await sql`alter table users add column updated_at timestamptz default CURRENT_TIMESTAMP not null`.execute(db);
  await sql`alter table users add column two_factor_enabled boolean default false`.execute(db);
  // Existing people were created by an admin: treat their email as verified (needed to link Google/Microsoft sign-in).
  await sql`update users set email_verified = true`.execute(db);

  await sql`create table "session" ("id" text not null primary key, "expiresAt" timestamptz not null, "token" text not null unique, "createdAt" timestamptz default CURRENT_TIMESTAMP not null, "updatedAt" timestamptz not null, "ipAddress" text, "userAgent" text, "userId" text not null references "users" ("id") on delete cascade)`.execute(db);
  await sql`create table "account" ("id" text not null primary key, "accountId" text not null, "providerId" text not null, "userId" text not null references "users" ("id") on delete cascade, "accessToken" text, "refreshToken" text, "idToken" text, "accessTokenExpiresAt" timestamptz, "refreshTokenExpiresAt" timestamptz, "scope" text, "password" text, "createdAt" timestamptz default CURRENT_TIMESTAMP not null, "updatedAt" timestamptz not null)`.execute(db);
  await sql`create table "verification" ("id" text not null primary key, "identifier" text not null, "value" text not null, "expiresAt" timestamptz not null, "createdAt" timestamptz default CURRENT_TIMESTAMP not null, "updatedAt" timestamptz default CURRENT_TIMESTAMP not null)`.execute(db);
  await sql`create table "twoFactor" ("id" text not null primary key, "secret" text not null, "backupCodes" text not null, "userId" text not null references "users" ("id") on delete cascade, "verified" boolean, "failedVerificationCount" integer, "lockedUntil" timestamptz)`.execute(db);
  await sql`create table "apikey" ("id" text not null primary key, "configId" text not null, "name" text, "start" text, "referenceId" text not null, "prefix" text, "key" text not null, "refillInterval" integer, "refillAmount" integer, "lastRefillAt" timestamptz, "enabled" boolean, "rateLimitEnabled" boolean, "rateLimitTimeWindow" integer, "rateLimitMax" integer, "requestCount" integer, "remaining" integer, "lastRequest" timestamptz, "expiresAt" timestamptz, "createdAt" timestamptz not null, "updatedAt" timestamptz not null, "permissions" text, "metadata" text)`.execute(db);
  for (const q of [
    sql`create index "session_userId_idx" on "session" ("userId")`, sql`create index "account_userId_idx" on "account" ("userId")`,
    sql`create index "verification_identifier_idx" on "verification" ("identifier")`, sql`create index "twoFactor_secret_idx" on "twoFactor" ("secret")`,
    sql`create index "twoFactor_userId_idx" on "twoFactor" ("userId")`, sql`create index "apikey_configId_idx" on "apikey" ("configId")`,
    sql`create index "apikey_referenceId_idx" on "apikey" ("referenceId")`, sql`create index "apikey_key_idx" on "apikey" ("key")`,
  ]) await q.execute(db);

  await sql`create table roles (id text primary key, name text not null, description text not null default '', permissions jsonb not null default '{}', created_at timestamptz not null default now())`.execute(db);
  await sql`create table auth_throttle (key text primary key, count integer not null default 0, until timestamptz not null)`.execute(db);

  // Passwords: one credential account per user, holding the existing Argon2id hash.
  await sql`insert into "account" ("id", "accountId", "providerId", "userId", "password", "createdAt", "updatedAt")
            select gen_random_uuid()::text, id, 'credential', id, password_hash, created_at, now() from users where password_hash is not null`.execute(db);
  // API keys: same SHA-256, hex → base64url without padding; permissions matching the old scope.
  await sql`insert into "apikey" ("id", "configId", "name", "start", "referenceId", "prefix", "key", "enabled", "rateLimitEnabled", "requestCount", "lastRequest", "createdAt", "updatedAt", "permissions")
            select k.id, 'default', k.name, k.prefix, (select id from users where role = 'admin' order by created_at limit 1), 'vats_live_',
                   rtrim(translate(encode(decode(k.hash, 'hex'), 'base64'), '+/', '-_'), '='), true, false, 0, k.last_used_at, k.created_at, now(),
                   case when k.scope = 'runs:write' then '{"run":["read","create"],"batch":["read"],"agent":["read"],"suite":["read"],"sheet":["read"]}'
                        else '{"run":["read"],"batch":["read"],"agent":["read"],"suite":["read"],"sheet":["read"]}' end
            from api_keys k where k.revoked_at is null and exists (select 1 from users where role = 'admin')`.execute(db);
}

export async function down(db: Kysely<unknown>) {
  for (const t of ['auth_throttle', 'roles', 'apikey', 'twoFactor', 'verification', 'account', 'session']) await sql`drop table if exists ${sql.id(t)}`.execute(db);
  for (const c of ['two_factor_enabled', 'updated_at', 'image', 'email_verified']) await sql`alter table users drop column if exists ${sql.id(c)}`.execute(db);
  await sql`update users set role = 'member' where role not in ('admin', 'member', 'viewer')`.execute(db);
  await sql`alter table users add constraint users_role_check check (role in ('admin','member','viewer'))`.execute(db);
}
