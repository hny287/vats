import { TeamSettings } from '@/components/vats/team-settings';
import { can, requirePage } from '@/lib/server/auth';
import { listRoles, listUsers } from '@/lib/server/repo';

export const metadata = { title: 'Team and roles · Settings · VATS' };

export default async function TeamPage() {
  const u = await requirePage('team', 'read');
  const [team, roles] = await Promise.all([listUsers(), listRoles()]);
  return <TeamSettings users={team} roles={roles} me={u.id} isAdmin={can(u, 'team', 'manage')} />;
}
