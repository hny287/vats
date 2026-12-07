import { requirePage } from '@/lib/server/auth';
import { PlatformsView } from '@/components/vats/platforms-view';
import { apiStats } from '@/lib/server/repo';

export const dynamic = 'force-dynamic';

export default async function PlatformsPage() {
  await requirePage('connection', 'read');
  return <PlatformsView api={await apiStats()} />;
}
