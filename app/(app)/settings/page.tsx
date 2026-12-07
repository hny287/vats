import { SettingsView } from '@/components/vats/settings-view';
import { can, requireUser } from '@/lib/server/auth';
import { getSettings, listRoles, listUsers } from '@/lib/server/repo';
import { localUsage } from '@/lib/server/storage';
import { db } from '@/lib/server/db';

export const dynamic = 'force-dynamic';

export default async function SettingsPage() {
  const [s, user, store, team, roles] = await Promise.all([getSettings(), requireUser(), db.selectFrom('components').select('adapter').where('kind', '=', 'storage').where('is_default', '=', true).executeTakeFirst(), listUsers(), listRoles()]);
  return <SettingsView values={s.values} keys={s.keys} hooks={s.hooks} notify={s.notify} storage={s.storage} usage={localUsage()} storageActive={store?.adapter ?? 'disk'} team={team} roles={roles} me={user.id} isAdmin={can(user, 'team', 'manage')} user={{ name: user.name, email: user.email, twoFactor: user.twoFactor }} livekit={{ url: process.env.LIVEKIT_URL ?? 'not set', key: process.env.LIVEKIT_API_KEY ?? 'not set' }} publicUrl={process.env.PUBLIC_URL ?? 'not set'} />;
}
