import 'server-only';
import { cookies } from 'next/headers';
import { db } from '@/lib/server/db';
import { SESSION_COOKIE, verifySession } from '@/lib/auth-token';

export { hashPassword, verifyPassword } from '@/lib/password';

export type User = { id: string; email: string; name: string; role: 'admin' | 'member' };

export async function currentUser(): Promise<User | null> {
  const s = await verifySession((await cookies()).get(SESSION_COOKIE)?.value);
  if (!s) return null;
  const u = await db.selectFrom('users').select(['id', 'email', 'name', 'role', 'disabled', 'session_version']).where('id', '=', s.uid).executeTakeFirst();
  if (!u || u.disabled || u.session_version !== s.version) return null;
  return { id: u.id, email: u.email, name: u.name, role: u.role as User['role'] };
}

export async function requireUser(): Promise<User> {
  const u = await currentUser();
  if (!u) throw new Error('Not signed in.');
  return u;
}

export async function hasUsers() {
  return !!(await db.selectFrom('users').select('id').limit(1).executeTakeFirst());
}
