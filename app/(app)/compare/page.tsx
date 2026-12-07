import { requirePage } from '@/lib/server/auth';
import { Suspense } from 'react';
import { Compare } from '@/components/vats/compare';

export default async function ComparePage() {
  await requirePage('run', 'read');
  return <Suspense><Compare /></Suspense>;
}
