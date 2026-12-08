import { requirePage } from '@/lib/server/auth';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { PageHeader } from '@/components/vats/page-header';
import { DeleteButton } from '@/components/vats/delete-agent';
import { SheetEditor } from '@/components/vats/sheet-editor';
import { SheetAnalytics } from '@/components/vats/sheet-analytics';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { getSheet } from '@/lib/server/repo';


export default async function SheetPage({ params }: { params: Promise<{ id: string }> }) {
  await requirePage('sheet', 'read');
  const { id } = await params;
  const h = await getSheet(id);
  if (!h) notFound();
  return (
    <>
      <PageHeader crumb={<span><Link href="/sheets" className="hover:underline">Scoring sheets</Link> / {h.name}</span>} title={h.name} description="Every criterion needs a rubric. Measured criteria map numbers to levels, and judged criteria describe each level for the judge." actions={<DeleteButton kind="sheet" id={h.id} name={h.name} />} />
      <div className="p-4 md:p-8">
        <Tabs defaultValue="analytics">
          <TabsList><TabsTrigger value="analytics">Analytics</TabsTrigger><TabsTrigger value="edit">Edit criteria</TabsTrigger></TabsList>
          <TabsContent value="analytics" className="mt-4"><SheetAnalytics sheet={h} /></TabsContent>
          <TabsContent value="edit" className="mt-4"><SheetEditor sheet={h} /></TabsContent>
        </Tabs>
      </div>
    </>
  );
}
