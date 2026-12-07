import nodemailer from 'nodemailer';
import { db } from '@/lib/server/db';
import { unseal } from '@/lib/server/vault';

/** Password-reset email through the SMTP server in Settings → Notifications. Without SMTP, the link is logged for an admin. */
export async function sendResetEmail(to: string, name: string, url: string) {
  const s = ((await db.selectFrom('settings').select('value').where('key', '=', 'notify').executeTakeFirst())?.value ?? {}) as { email?: { host?: string; port?: number; user?: string; pass?: string; from?: string } };
  const m = s.email;
  if (!m?.host) { console.warn(`password reset for ${to}: no SMTP set up (Settings → Notifications); nothing was sent`); return false; }
  const t = nodemailer.createTransport({ host: m.host, port: m.port || 587, secure: (m.port || 587) === 465, auth: m.user ? { user: m.user, pass: m.pass ? unseal(m.pass) ?? '' : '' } : undefined });
  await t.sendMail({ from: m.from || m.user, to, subject: 'Reset your VATS password', text: `Hi ${name},\n\nSomeone asked to reset the password for this VATS account. If it was you, open this link within an hour:\n\n${url}\n\nIf it wasn't, ignore this email; your password stays as it is.` });
  return true;
}
