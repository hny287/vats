import { NotificationsSettings } from '@/components/vats/notifications-settings';
import { requirePage } from '@/lib/server/auth';
import { getSettings } from '@/lib/server/repo';

export const metadata = { title: 'Notifications · Settings · VATS' };

export default async function NotificationsPage() {
  await requirePage('notification', 'manage');
  const s = await getSettings();
  return <NotificationsSettings hooks={s.hooks} notify={s.notify} />;
}
