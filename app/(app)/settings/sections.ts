import type { Resource } from '@/lib/permissions';
import type { NavGroup } from '@/components/vats/settings-nav';

/** Every settings section, grouped, with the permission needed to open it (null = everyone). */
export const SECTIONS: { group: string; slug: string; label: string; need: [Resource, string] | null }[] = [
  { group: 'You', slug: 'account', label: 'Account and security', need: null },
  { group: 'Workspace', slug: 'general', label: 'General', need: ['settings', 'read'] },
  { group: 'Workspace', slug: 'run-defaults', label: 'Run defaults', need: ['settings', 'read'] },
  { group: 'Workspace', slug: 'scoring', label: 'Scoring', need: ['settings', 'read'] },
  { group: 'Workspace', slug: 'cost', label: 'Cost', need: ['settings', 'read'] },
  { group: 'Workspace', slug: 'team', label: 'Team and roles', need: ['team', 'read'] },
  { group: 'Workspace', slug: 'security', label: 'Security', need: ['settings', 'read'] },
  { group: 'Integrations', slug: 'api-keys', label: 'API keys', need: ['apiKey', 'manage'] },
  { group: 'Integrations', slug: 'notifications', label: 'Notifications', need: ['notification', 'manage'] },
  { group: 'Infrastructure', slug: 'system', label: 'System', need: ['settings', 'read'] },
  { group: 'Infrastructure', slug: 'room-server', label: 'Room server', need: ['settings', 'read'] },
  { group: 'Infrastructure', slug: 'data', label: 'Recordings and data', need: ['settings', 'read'] },
  { group: 'Infrastructure', slug: 'audit', label: 'Audit log', need: ['audit', 'read'] },
];

export const navGroups = (allowed: (need: [Resource, string] | null) => boolean): NavGroup[] =>
  [...new Set(SECTIONS.map((s) => s.group))]
    .map((g) => ({ label: g, items: SECTIONS.filter((s) => s.group === g && allowed(s.need)).map((s) => ({ href: `/settings/${s.slug}`, label: s.label })) }))
    .filter((g) => g.items.length);
