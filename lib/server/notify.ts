import { createHmac } from 'node:crypto';
import nodemailer from 'nodemailer';
import { db } from '@/lib/server/db';
import { unseal } from '@/lib/server/vault';

export const EVENTS = ['run.finished', 'run.failed', 'regression.opened'] as const;
export type NotifyEvent = (typeof EVENTS)[number];
export type NotifySettings = {
  slack?: { url?: string; events?: NotifyEvent[] };
  email?: { host?: string; port?: number; user?: string; pass?: string; from?: string; to?: string; events?: NotifyEvent[] };
};

const base = () => (process.env.PUBLIC_URL ?? '').replace(/\/$/, '');

/** One event to every channel subscribed to it: webhooks (signed), Slack, email. Failures are recorded, never thrown. */
export async function notify(event: NotifyEvent, payload: { title: string; text: string; runId?: string; batchId?: string; data?: Record<string, unknown> }) {
  const link = payload.batchId ? `${base()}/batches/${payload.batchId}` : payload.runId ? `${base()}/runs/${payload.runId}` : base();
  const body = JSON.stringify({ event, at: new Date().toISOString(), title: payload.title, text: payload.text, url: link, ...payload.data });
  const results: { channel: string; ok: boolean; error?: string }[] = [];

  const hooks = await db.selectFrom('webhooks').selectAll().execute();
  for (const h of hooks.filter((x) => (x.events ?? []).includes(event))) {
    const t0 = Date.now();
    try {
      const secret = h.secret ? unseal(h.secret) ?? '' : '';
      const r = await fetch(h.url, {
        method: 'POST', body, signal: AbortSignal.timeout(10_000),
        headers: { 'content-type': 'application/json', 'user-agent': 'VATS-Webhooks/1', 'x-vats-event': event, ...(secret ? { 'x-vats-signature': `sha256=${createHmac('sha256', secret).update(body).digest('hex')}` } : {}) },
      });
      await db.updateTable('webhooks').set({ status: r.ok ? 'ok' : 'error', last_delivery: JSON.stringify({ at: new Date().toISOString(), event, status: r.status, ms: Date.now() - t0 }) }).where('id', '=', h.id).execute();
      results.push({ channel: `webhook ${h.url}`, ok: r.ok, ...(r.ok ? {} : { error: `HTTP ${r.status}` }) });
    } catch (e) {
      await db.updateTable('webhooks').set({ status: 'error', last_delivery: JSON.stringify({ at: new Date().toISOString(), event, error: (e as Error).message.slice(0, 200) }) }).where('id', '=', h.id).execute();
      results.push({ channel: `webhook ${h.url}`, ok: false, error: (e as Error).message });
    }
  }

  const s = ((await db.selectFrom('settings').select('value').where('key', '=', 'notify').executeTakeFirst())?.value ?? {}) as NotifySettings;
  const slackUrl = s.slack?.url ? unseal(s.slack.url) : null;
  if (slackUrl && (s.slack?.events ?? EVENTS).includes(event)) {
    try {
      const r = await fetch(slackUrl, { method: 'POST', headers: { 'content-type': 'application/json' }, signal: AbortSignal.timeout(10_000), body: JSON.stringify({ text: `*${payload.title}*\n${payload.text}\n<${link}|Open in VATS>` }) });
      results.push({ channel: 'slack', ok: r.ok, ...(r.ok ? {} : { error: `HTTP ${r.status}` }) });
    } catch (e) { results.push({ channel: 'slack', ok: false, error: (e as Error).message }); }
  }
  const m = s.email;
  if (m?.host && m.to && (m.events ?? EVENTS).includes(event)) {
    try {
      const t = nodemailer.createTransport({ host: m.host, port: m.port || 587, secure: (m.port || 587) === 465, auth: m.user ? { user: m.user, pass: m.pass ? unseal(m.pass) ?? '' : '' } : undefined });
      await t.sendMail({ from: m.from || m.user, to: m.to, subject: `[VATS] ${payload.title}`, text: `${payload.text}\n\n${link}` });
      results.push({ channel: 'email', ok: true });
    } catch (e) { results.push({ channel: 'email', ok: false, error: (e as Error).message }); }
  }
  for (const r of results.filter((x) => !x.ok)) console.error(`notify ${event} → ${r.channel} failed: ${r.error}`);
  return results;
}
