import { BatchesView } from '@/components/vats/batches-view';
import { listBatches } from '@/lib/server/repo';

export const dynamic = 'force-dynamic';

export default async function BatchesPage() {
  return <BatchesView batches={await listBatches()} />;
}
