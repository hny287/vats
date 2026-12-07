import { RunDefaultsForm } from '@/components/vats/settings-forms';
import { can, requirePage } from '@/lib/server/auth';
import { getSettings } from '@/lib/server/repo';

export const metadata = { title: 'Run defaults · Settings · VATS' };

export default async function RunDefaultsSettings() {
  const u = await requirePage('settings', 'read');
  const s = await getSettings();
  return <RunDefaultsForm rd={s.values.run_defaults ?? {}} canEdit={can(u, 'settings', 'manage')} />;
}
