'use server';

import { cookies, headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { sql } from 'kysely';
import { db } from '@/lib/server/db';
import { hasUsers, hashPassword, requireUser, verifyPassword } from '@/lib/server/auth';
import { SESSION_COOKIE, SESSION_DAYS, signSession } from '@/lib/auth-token';

// ponytail: in-memory limiter, per process. Move to the database if the app ever runs on more than one process.
const attempts = new Map<string, { n: number; until: number }>();
const LIMIT = 8, WINDOW = 15 * 60_000;
function limited(key: string) {
  const a = attempts.get(key);
  if (a && a.until > Date.now() && a.n >= LIMIT) return true;
  return false;
}
function fail(key: string) {
  const a = attempts.get(key);
  attempts.set(key, a && a.until > Date.now() ? { n: a.n + 1, until: a.until } : { n: 1, until: Date.now() + WINDOW });
}

async function startSession(uid: string, version: number) {
  const h = await headers();
  const secure = h.get('x-forwarded-proto') === 'https';
  (await cookies()).set(SESSION_COOKIE, await signSession(uid, version), { httpOnly: true, sameSite: 'lax', secure, path: '/', maxAge: SESSION_DAYS * 86400 });
  await db.updateTable('users').set({ last_login_at: new Date().toISOString() }).where('id', '=', uid).execute();
}
const safeNext = (n: unknown) => (typeof n === 'string' && n.startsWith('/') && !n.startsWith('//') ? n : '/');

export async function login(_: unknown, form: FormData): Promise<{ error: string }> {
  const email = String(form.get('email') ?? '').trim().toLowerCase();
  const password = String(form.get('password') ?? '');
  const ip = (await headers()).get('x-forwarded-for')?.split(',')[0]?.trim() || 'local';
  const key = `${ip}|${email}`;
  if (limited(key)) return { error: 'Too many attempts. Try again in 15 minutes.' };
  if (!email || !password) return { error: 'Enter your email and password.' };
  const u = await db.selectFrom('users').select(['id', 'password_hash', 'disabled', 'session_version']).where(sql`lower(email)`, '=', email).executeTakeFirst();
  const ok = u && !u.disabled && (await verifyPassword(u.password_hash, password));
  if (!ok) { fail(key); return { error: 'Email or password is wrong.' }; }
  attempts.delete(key);
  await startSession(u.id, u.session_version);
  redirect(safeNext(form.get('next')));
}

export async function setupAdmin(_: unknown, form: FormData): Promise<{ error: string }> {
  if (await hasUsers()) return { error: 'An admin already exists. Sign in instead.' };
  const name = String(form.get('name') ?? '').trim();
  const email = String(form.get('email') ?? '').trim().toLowerCase();
  const password = String(form.get('password') ?? '');
  if (!name || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return { error: 'Enter your name and a valid email.' };
  if (password.length < 12) return { error: 'Use at least 12 characters for the password.' };
  if (password !== String(form.get('confirm') ?? '')) return { error: 'The passwords do not match.' };
  const u = await db.insertInto('users').values({ name, email, password_hash: await hashPassword(password), role: 'admin' }).returning(['id', 'session_version']).executeTakeFirstOrThrow();
  await startSession(u.id, u.session_version);
  redirect('/');
}

export async function logout() {
  (await cookies()).delete(SESSION_COOKIE);
  redirect('/login');
}

export async function logoutEverywhere() {
  const u = await requireUser();
  await db.updateTable('users').set({ session_version: sql`session_version + 1` }).where('id', '=', u.id).execute();
  (await cookies()).delete(SESSION_COOKIE);
  redirect('/login');
}

export async function changePassword(_: unknown, form: FormData): Promise<{ error?: string; ok?: boolean }> {
  const me = await requireUser();
  const cur = String(form.get('current') ?? ''), next = String(form.get('next') ?? '');
  const u = await db.selectFrom('users').select(['password_hash']).where('id', '=', me.id).executeTakeFirstOrThrow();
  if (!(await verifyPassword(u.password_hash, cur))) return { error: 'Current password is wrong.' };
  if (next.length < 12) return { error: 'Use at least 12 characters.' };
  const r = await db.updateTable('users').set({ password_hash: await hashPassword(next), session_version: sql`session_version + 1` }).where('id', '=', me.id).returning('session_version').executeTakeFirstOrThrow();
  await startSession(me.id, r.session_version);
  return { ok: true };
}
