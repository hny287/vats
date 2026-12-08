import { requirePage } from '@/lib/server/auth';
import { InsightsView } from '@/components/vats/insights-view';
import { confidenceHistogram, listReviews } from '@/lib/server/repo';

export const dynamic = 'force-dynamic';

export default async function InsightsPage() {
  await requirePage('run', 'read');
  const [reviews, confidence] = await Promise.all([listReviews(), confidenceHistogram()]);
  return <InsightsView reviews={reviews} confidence={confidence} />;
}
