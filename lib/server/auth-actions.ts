'use server';

import { headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { sql } from 'kysely';
import QRCode from 'qrcode';
import { db } from '@/lib/server/db';
import { auth } from '@/lib/server/better-auth';
import { hasUsers, requireUser } from '@/lib/server/auth';

const safeNext = (n: unknown) => (typeof n === 'string' && n.startsWith('/') && !n.startsWith('//') ? n : '/');
const msg = (e: unknown) => ((e as { body?: { message?: string } })?.body?.message ?? (e as Error)?.message ?? 'Something went wrong.');

/** Failed sign-ins per address + email, kept in the database so restarts don't reset them. */
const LIMIT = 8, WINDOW_MIN = 15;
async function throttled(key: string) {
  const r = await db.selectFrom('auth_throttle').select(['count', 'until']).where('key', '=', key).executeTakeFirst();
  return !!r && new Date(r.until) > new Date() && r.count >= LIMIT;
}
async function failed(key: string) {
  await sql`insert into auth_throttle (key, count, until) values (${key}, 1, now() + make_interval(mins => ${WINDOW_MIN}))
            on conflict (key) do update set count = case when auth_throttle.until > now() then auth_throttle.count + 1 else 1 end,
                                            until = case when auth_throttle.until > now() then auth_throttle.until else now() + make_interval(mins => ${WINDOW_MIN}) end`.execute(db);
}
const throttleKey = async (email: string) => `${(await headers()).get('x-forwarded-for')?.split(',')[0]?.trim() || 'local'}|${email}`;

export type LoginState = { error?: string; twoFactor?: boolean; next?: string };

export async function login(_: LoginState | undefined, form: FormData): Promise<LoginState> {
  const email = String(form.get('email') ?? '').trim().toLowerCase();
  const password = String(form.get('password') ?? '');
  const next = safeNext(form.get('next'));
  if (!email || !password) return { error: 'Enter your email and password.' };
  const key = await throttleKey(email);
  if (await throttled(key)) return { error: 'Too many attempts. Try again in 15 minutes.' };
  let r: unknown;
  try { r = await auth.api.signInEmail({ body: { email, password }, headers: await headers() }); }
  catch (e) {
    await failed(key);
    const m = msg(e);
    return { error: /disabled/i.test(m) ? m : 'Email or password is wrong.' };
  }
  await db.deleteFrom('auth_throttle').where('key', '=', key).execute();
  // Two-factor on: Better Auth set a short-lived 2FA cookie; the form asks for the code next.
  if (r && typeof r === 'object' && 'twoFactorRedirect' in r) return { twoFactor: true, next };
  redirect(next);
}

export async function verifyTwoFactor(_: LoginState | undefined, form: FormData): Promise<LoginState> {
  const code = String(form.get('code') ?? '').replace(/\s+/g, '');
  const next = safeNext(form.get('next'));
  const trustDevice = form.get('trust') === 'on';
  if (!code) return { twoFactor: true, next, error: 'Enter the code.' };
  try {
    if (/^\d{6}$/.test(code)) await auth.api.verifyTOTP({ body: { code, trustDevice }, headers: await headers() });
    else await auth.api.verifyBackupCode({ body: { code, trustDevice }, headers: await headers() });
  } catch (e) {
    return { twoFactor: true, next, error: /expired|invalid two factor cookie/i.test(msg(e)) ? 'That took too long. Sign in again.' : 'That code is not right.' };
  }
  redirect(next);
}

/** The very first account on a fresh install (no one exists yet). After that, people are added in Settings → Team. */
export async function setupAdmin(_: unknown, form: FormData): Promise<{ error: string }> {
  if (await hasUsers()) return { error: 'An admin already exists. Sign in instead.' };
  const name = String(form.get('name') ?? '').trim();
  const email = String(form.get('email') ?? '').trim().toLowerCase();
  const password = String(form.get('password') ?? '');
  if (!name || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return { error: 'Enter your name and a valid email.' };
  if (password.length < 12) return { error: 'Use at least 12 characters for the password.' };
  if (password !== String(form.get('confirm') ?? '')) return { error: 'The passwords do not match.' };
  const ctx = await auth.$context;
  const u = await ctx.internalAdapter.createUser({ email, name, emailVerified: true, role: 'admin' } as never, { method: 'admin' });
  await ctx.internalAdapter.linkAccount({ userId: u.id, providerId: 'credential', accountId: u.id, password: await ctx.password.hash(password) });
  await auth.api.signInEmail({ body: { email, password }, headers: await headers() });
  redirect('/');
}

export async function logout() {
  await auth.api.signOut({ headers: await headers() }).catch(() => {});
  redirect('/login');
}

export async function logoutEverywhere() {
  await requireUser();
  await auth.api.revokeSessions({ headers: await headers() }).catch(() => {});
  redirect('/login');
}

export async function changePassword(_: unknown, form: FormData): Promise<{ error?: string; ok?: boolean }> {
  await requireUser();
  const cur = String(form.get('current') ?? ''), next = String(form.get('next') ?? '');
  if (next.length < 12) return { error: 'Use at least 12 characters.' };
  try { await auth.api.changePassword({ body: { currentPassword: cur, newPassword: next, revokeOtherSessions: true }, headers: await headers() }); }
  catch (e) { return { error: /password/i.test(msg(e)) ? 'Current password is wrong.' : msg(e) }; }
  return { ok: true };
}

/** Always answers the same way, so it can't be used to find out who has an account. */
export async function requestReset(_: unknown, form: FormData): Promise<{ sent?: boolean; error?: string }> {
  const email = String(form.get('email') ?? '').trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return { error: 'Enter your email.' };
  const key = await throttleKey(`reset:${email}`);
  if (await throttled(key)) return { sent: true };
  await failed(key); // counts requests, so one address can't be flooded with emails
  await auth.api.requestPasswordReset({ body: { email, redirectTo: '/reset-password' } }).catch(() => {});
  return { sent: true };
}

export async function resetPassword(_: unknown, form: FormData): Promise<{ error?: string }> {
  const token = String(form.get('token') ?? ''), password = String(form.get('password') ?? '');
  if (password.length < 12) return { error: 'Use at least 12 characters.' };
  if (password !== String(form.get('confirm') ?? '')) return { error: 'The passwords do not match.' };
  try { await auth.api.resetPassword({ body: { newPassword: password, token } }); }
  catch { return { error: 'This reset link is invalid or has expired. Ask for a new one.' }; }
  redirect('/login?reset=1');
}

/* Two-factor setup (Settings → Account and security) */
export async function startTwoFactor(password: string): Promise<{ ok: true; qr: string; uri: string; backupCodes: string[] } | { ok: false; error: string }> {
  try {
    await requireUser();
    const r = await auth.api.enableTwoFactor({ body: { password }, headers: await headers() }) as { totpURI: string; backupCodes: string[] };
    return { ok: true, uri: r.totpURI, backupCodes: r.backupCodes, qr: await QRCode.toDataURL(r.totpURI, { margin: 1, width: 220 }) };
  } catch (e) { return { ok: false, error: /password/i.test(msg(e)) ? 'Password is wrong.' : msg(e) }; }
}
export async function confirmTwoFactor(code: string): Promise<{ ok: true } | { ok: false; error: string }> {
  try { await requireUser(); await auth.api.verifyTOTP({ body: { code: code.replace(/\s+/g, '') }, headers: await headers() }); return { ok: true }; }
  catch { return { ok: false, error: 'That code is not right. Use the current 6-digit code from your app.' }; }
}
export async function disableTwoFactor(password: string): Promise<{ ok: true } | { ok: false; error: string }> {
  try { await requireUser(); await auth.api.disableTwoFactor({ body: { password }, headers: await headers() }); return { ok: true }; }
  catch (e) { return { ok: false, error: /password/i.test(msg(e)) ? 'Password is wrong.' : msg(e) }; }
}
