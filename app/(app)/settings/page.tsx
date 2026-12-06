import { SettingsView } from '@/components/vats/settings-view';
import { requireUser } from '@/lib/server/auth';
import { getSettings } from '@/lib/server/repo';
import { localUsage } from '@/lib/server/storage';
import { db } from '@/lib/server/db';

export const dynamic = 'force-dynamic';

export default async function SettingsPage() {
  const [s, user, store] = await Promise.all([getSettings(), requireUser(), db.selectFrom('components').select('adapter').where('kind', '=', 'storage').where('is_default', '=', true).executeTakeFirst()]);
  return <SettingsView values={s.values} keys={s.keys} hooks={s.hooks} notify={s.notify} storage={s.storage} usage={localUsage()} storageActive={store?.adapter ?? 'disk'} user={{ name: user.name, email: user.email }} livekit={{ url: process.env.LIVEKIT_URL ?? 'not set', key: process.env.LIVEKIT_API_KEY ?? 'not set' }} publicUrl={process.env.PUBLIC_URL ?? 'not set'} />;
}
