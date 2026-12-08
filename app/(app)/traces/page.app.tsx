import { requirePage } from '@/lib/server/auth';
import { Suspense } from 'react';
import { Traces } from '@/components/vats/traces';
import { listJudgeCalls } from '@/lib/server/repo';

export const dynamic = 'force-dynamic';

export default async function TracesPage() {
  await requirePage('run', 'read');
  return <Suspense><Traces calls={await listJudgeCalls()} /></Suspense>;
}
