import { requirePage } from '@/lib/server/auth';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { PageHeader } from '@/components/vats/page-header';
import { DeleteButton } from '@/components/vats/delete-agent';
import { SuiteEditor } from '@/components/vats/suite-editor';
import { SuiteResults } from '@/components/vats/suite-results';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { getSuite } from '@/lib/server/repo';


export default async function SuitePage({ params }: { params: Promise<{ id: string }> }) {
  await requirePage('suite', 'read');
  const { id } = await params;
  const s = await getSuite(id);
  if (!s) notFound();
  return (
    <>
      <PageHeader crumb={<span><Link href="/suites" className="hover:underline">Test suites</Link> / {s.name}</span>} title={s.name} description={s.description} actions={<DeleteButton kind="suite" id={s.id} name={s.name} />} />
      <div className="p-4 md:p-8">
        <Tabs defaultValue="results">
          <TabsList><TabsTrigger value="results">Results</TabsTrigger><TabsTrigger value="cases">Edit cases</TabsTrigger></TabsList>
          <TabsContent value="results" className="mt-4"><SuiteResults suite={s} /></TabsContent>
          <TabsContent value="cases" className="mt-4"><SuiteEditor suite={s} /></TabsContent>
        </Tabs>
      </div>
    </>
  );
}
