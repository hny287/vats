import { GeneralForm } from '@/components/vats/settings-forms';
import { can, requirePage } from '@/lib/server/auth';
import { getSettings } from '@/lib/server/repo';

export const metadata = { title: 'General · Settings · VATS' };

export default async function GeneralSettings() {
  const u = await requirePage('settings', 'read');
  const s = await getSettings();
  return <GeneralForm ws={s.values.workspace ?? {}} publicUrl={process.env.PUBLIC_URL ?? 'not set'} canEdit={can(u, 'settings', 'manage')} />;
}
