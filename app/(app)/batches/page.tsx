import { requirePage } from '@/lib/server/auth';
import { BatchesView } from '@/components/vats/batches-view';
import { listBatches, listSchedules } from '@/lib/server/repo';

export const dynamic = 'force-dynamic';

export default async function BatchesPage() {
  await requirePage('batch', 'read');
  const [batches, schedules] = await Promise.all([listBatches(), listSchedules()]);
  return <BatchesView batches={batches} schedules={schedules} />;
}
