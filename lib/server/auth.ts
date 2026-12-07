import 'server-only';
import { headers } from 'next/headers';
import { notFound, redirect } from 'next/navigation';
import { db } from '@/lib/server/db';
import { auth } from '@/lib/server/better-auth';
import { setting } from '@/lib/server/settings';
import { BUILT_IN_ROLES, allows, clean, type Permissions, type Resource } from '@/lib/permissions';

export { hashPassword, verifyPassword } from '@/lib/password';

/** A role is a built-in name (admin, member, viewer) or the id of a role an admin made. */
export type Role = string;
export type User = { id: string; email: string; name: string; role: Role; roleName: string; permissions: Permissions; twoFactor: boolean };

/** The permissions behind a role. Unknown roles get nothing. */
export async function roleInfo(role: string): Promise<{ name: string; permissions: Permissions }> {
  const builtIn = BUILT_IN_ROLES[role as keyof typeof BUILT_IN_ROLES];
  if (builtIn) return { name: builtIn.label, permissions: builtIn.permissions };
  const r = await db.selectFrom('roles').select(['name', 'permissions']).where('id', '=', role).executeTakeFirst();
  return r ? { name: r.name, permissions: clean(r.permissions) } : { name: 'No role', permissions: {} };
}

/** The signed-in person (Better Auth session, checked against the database), with their role's permissions. */
export async function currentUser(): Promise<User | null> {
  const s = await auth.api.getSession({ headers: await headers() }).catch(() => null);
  if (!s) return null;
  const u = s.user as typeof s.user & { role?: string; disabled?: boolean; twoFactorEnabled?: boolean };
  if (u.disabled) return null;
  // Settings → Security: sessions end this many days after sign-in, however active they were.
  const { sessionDays } = await setting('security');
  if (Date.now() - new Date(s.session.createdAt).getTime() > sessionDays * 86_400_000) {
    await db.deleteFrom('session').where('id', '=', s.session.id).execute();
    return null;
  }
  const role = u.role ?? 'viewer';
  const info = await roleInfo(role);
  return { id: u.id, email: u.email, name: u.name, role, roleName: info.name, permissions: info.permissions, twoFactor: !!u.twoFactorEnabled };
}

export async function requireUser(): Promise<User> {
  const u = await currentUser();
  if (!u) throw new Error('Not signed in.');
  return u;
}

export const can = (u: Pick<User, 'permissions'> | null, resource: Resource, action: string) => allows(u?.permissions, resource, action);

/** Throws unless the signed-in person's role allows `resource:action`. */
export async function requirePermission(resource: Resource, action: string): Promise<User> {
  const u = await requireUser();
  if (await mustEnroll2fa(u)) throw new Error('Your workspace requires two-factor sign-in. Set it up in Settings → Account and security first.');
  if (!can(u, resource, action)) throw new Error(`Your role (${u.roleName}) can't do this: it needs "${resource}: ${action}". Ask an admin.`);
  return u;
}

export async function hasUsers() {
  return !!(await db.selectFrom('users').select('id').limit(1).executeTakeFirst());
}

/** Settings → Security → require two-factor: true while this person still has to set it up. */
export const mustEnroll2fa = async (u: User) => !u.twoFactor && (await setting('security')).require2fa;

/** For pages: signed out → sign in; signed in without `resource:action` → 404 (we don't say what exists). */
export async function requirePage(resource: Resource, action = 'read'): Promise<User> {
  const u = await currentUser();
  if (!u) redirect('/login');
  if (!can(u, resource, action)) notFound();
  return u;
}
