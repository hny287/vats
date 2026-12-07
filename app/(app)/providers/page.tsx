import { requirePage } from '@/lib/server/auth';
import { ProvidersView } from '@/components/vats/providers-view';
import { judgeStats, reviewAgreement } from '@/lib/server/repo';

export const dynamic = 'force-dynamic';

export default async function ProvidersPage() {
  await requirePage('model', 'read');
  const [judge, agreement] = await Promise.all([judgeStats(), reviewAgreement()]);
  return <ProvidersView judge={judge} agreement={agreement} />;
}
