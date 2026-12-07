import { requirePage } from '@/lib/server/auth';
import { AlertsView, type Rule } from '@/components/vats/alerts-view';
import { db } from '@/lib/server/db';
import { listAlertRules, listAlerts } from '@/lib/server/repo';

export const dynamic = 'force-dynamic';

export default async function AlertsPage() {
  await requirePage('alert', 'read');
  const [alerts, rules, crit, hooks, notify] = await Promise.all([
    listAlerts(), listAlertRules(),
    db.selectFrom('criteria').select('name').distinct().orderBy('name').execute(),
    db.selectFrom('webhooks').select('events').execute(),
    db.selectFrom('settings').select('value').where('key', '=', 'notify').executeTakeFirst(),
  ]);
  const n = (notify?.value ?? {}) as { slack?: { url?: string; events?: string[] }; email?: { host?: string; to?: string; events?: string[] } };
  const channels = [
    ...(hooks.some((h) => (h.events ?? []).includes('regression.opened')) ? ['webhooks'] : []),
    ...(n.slack?.url && (n.slack.events ?? []).includes('regression.opened') ? ['Slack'] : []),
    ...(n.email?.host && n.email.to && (n.email.events ?? []).includes('regression.opened') ? ['email'] : []),
  ];
  const view: Rule[] = rules.map((r) => ({ id: r.id, name: r.name, enabled: r.enabled, severity: r.severity as Rule['severity'], target: r.target_id, condition: (r.condition ?? {}) as Record<string, unknown> }));
  return <AlertsView initial={alerts} rules={view} criteria={crit.map((c) => c.name)} channels={channels} />;
}
