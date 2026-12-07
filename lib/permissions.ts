/**
 * The permission catalogue: every resource and what can be done to it. Roles are sets of these (built-in or made by
 * admins in Settings → Team), every server action and API route names the one it needs, and API keys carry a subset.
 * Adding a capability = add it here, then check it where it happens.
 */
export const RESOURCES = {
  run: { label: 'Runs', actions: { read: 'See runs, reports and recordings', create: 'Start runs', stop: 'Stop runs', rescore: 'Rescore runs', delete: 'Delete runs', listen: 'Listen to runs live' } },
  batch: { label: 'Batches', actions: { read: 'See batches', create: 'Start batches', delete: 'Delete batches' } },
  schedule: { label: 'Schedules', actions: { read: 'See schedules', manage: 'Create, edit, pause and delete schedules' } },
  agent: { label: 'Agents', actions: { read: 'See agents and their config', create: 'Create testers and import agents', update: 'Edit testers, refetch agents', delete: 'Delete agents' } },
  suite: { label: 'Test suites', actions: { read: 'See suites', create: 'Create suites', update: 'Edit suites', delete: 'Delete suites' } },
  sheet: { label: 'Scoring sheets', actions: { read: 'See sheets', create: 'Create sheets', update: 'Edit sheets', delete: 'Delete sheets' } },
  review: { label: 'Review queue', actions: { read: 'See the review queue', decide: 'Confirm or override judgments' } },
  alert: { label: 'Regressions', actions: { read: 'See regressions and rules', update: 'Acknowledge and resolve', rules: 'Create, edit and delete rules' } },
  ai: { label: 'AI assist', actions: { draft: 'Draft testers, suites and sheets with the scorer LLM' } },
  connection: { label: 'Platform connections', actions: { read: 'See connections and their health', manage: 'Add, test and delete connections' } },
  model: { label: 'Scorer models', actions: { read: 'See models', manage: 'Add, test and enable models' } },
  component: { label: 'Components', actions: { manage: 'Switch defaults' } },
  settings: { label: 'Workspace settings', actions: { read: 'See settings', manage: 'Change workspace, run defaults, retention and storage' } },
  notification: { label: 'Notifications', actions: { manage: 'Webhooks, Slack and email' } },
  apiKey: { label: 'API keys', actions: { manage: 'Create and revoke API keys' } },
  team: { label: 'Team', actions: { read: 'See people and roles', manage: 'Add people, set roles, reset passwords, remove people' } },
  audit: { label: 'Audit log', actions: { read: 'See who changed what' } },
} as const;

export type Resource = keyof typeof RESOURCES;
export type Action<R extends Resource> = keyof (typeof RESOURCES)[R]['actions'] & string;
/** A permission set: resource → allowed actions. Same shape as Better Auth's statements. */
export type Permissions = { [R in Resource]?: Action<R>[] };

const all = <R extends Resource>(r: R) => Object.keys(RESOURCES[r].actions) as Action<R>[];
// Every read, except the audit log (emails and addresses): admins and roles that tick it.
const reads = Object.fromEntries((Object.keys(RESOURCES) as Resource[]).filter((r) => r !== 'audit' && 'read' in RESOURCES[r].actions).map((r) => [r, ['read']])) as Permissions;

/** Built-in roles. They can't be edited or deleted; admins add their own next to them. */
export const BUILT_IN_ROLES: Record<'admin' | 'member' | 'viewer', { label: string; description: string; permissions: Permissions }> = {
  admin: { label: 'Admin', description: 'Everything, including connections, models, settings, keys and people.', permissions: Object.fromEntries((Object.keys(RESOURCES) as Resource[]).map((r) => [r, all(r)])) as Permissions },
  member: {
    label: 'Member', description: 'Runs tests and manages agents, suites, sheets, schedules and regressions.',
    permissions: { ...reads, run: all('run'), batch: all('batch'), schedule: all('schedule'), agent: all('agent'), suite: all('suite'), sheet: all('sheet'), review: all('review'), alert: all('alert'), ai: all('ai') },
  },
  viewer: { label: 'Viewer', description: 'Sees everything, changes nothing.', permissions: reads },
};

/** Permissions an API key may be given (the public API's surface). */
export const API_KEY_PERMISSIONS: Permissions = { run: ['read', 'create', 'stop', 'rescore'], batch: ['read', 'create'], schedule: ['read'], agent: ['read'], suite: ['read'], sheet: ['read'] };

export function allows(have: Permissions | null | undefined, resource: Resource, action: string) {
  return !!have?.[resource]?.includes(action as never);
}
/** Keeps only real resource/action pairs (input from forms, the database or API keys). */
export function clean(p: unknown, within: Permissions = BUILT_IN_ROLES.admin.permissions): Permissions {
  const out: Record<string, string[]> = {};
  for (const [r, acts] of Object.entries((p ?? {}) as Record<string, unknown>)) {
    if (!(r in within) || !Array.isArray(acts)) continue;
    const ok = acts.filter((a) => typeof a === 'string' && (within[r as Resource] as string[] | undefined)?.includes(a));
    if (ok.length) out[r] = [...new Set(ok)];
  }
  return out as Permissions;
}
