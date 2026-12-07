import { requirePage } from '@/lib/server/auth';
import Link from 'next/link';
import { PageHeader } from '@/components/vats/page-header';
import { TesterForm } from '@/components/vats/tester-form';

export default async function NewTesterPage() {
  await requirePage('agent', 'create');
  return (
    <>
      <PageHeader crumb={<span><Link href="/agents" className="hover:underline">Agents</Link> / New tester</span>} title="New tester agent" description="Creates the agent on the platform you pick. You can reuse it across any suite." />
      <div className="p-4 md:p-8"><TesterForm /></div>
    </>
  );
}
