import { can, requirePage } from '@/lib/server/auth';
import { TalkPanel } from '@/components/vats/talk-panel';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { PageHeader } from '@/components/vats/page-header';
import { PlatformBadge, RoleBadge } from '@/components/vats/bits';
import { TesterForm } from '@/components/vats/tester-form';
import { TargetDashboard } from '@/components/vats/target-dashboard';
import { TesterStats } from '@/components/vats/tester-stats';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { getAgent, getAgentConfig } from '@/lib/server/repo';
import { DeleteButton } from '@/components/vats/delete-agent';
import { platform } from '@/lib/mock';


export default async function AgentPage({ params }: { params: Promise<{ id: string }> }) {
  const me = await requirePage('agent', 'read');
  const canTalk = can(me, 'run', 'create'); // talking uses real platform minutes, like a run
  const { id } = await params;
  const a = await getAgent(id);
  if (!a) notFound();
  const crumb = <span><Link href="/agents" className="hover:underline">Agents</Link> / {a.name}</span>;
  return (
    <>
      <PageHeader crumb={crumb} title={a.name} actions={<><RoleBadge role={a.role} /><PlatformBadge id={a.platform} /><DeleteButton kind="agent" id={a.id} name={a.name} platformLabel={a.platform !== 'custom' && !!a.connection && !a.remoteId.startsWith('pending-') ? platform(a.platform).label : undefined} /></>} />
      <div className="p-4 md:p-8">
        {canTalk && <div className="mb-6"><TalkPanel agentId={a.id} agentName={a.name} /></div>}
        {a.role === 'tester' ? (
          <Tabs defaultValue="performance">
            <TabsList><TabsTrigger value="performance">Performance</TabsTrigger><TabsTrigger value="settings">Settings</TabsTrigger></TabsList>
            <TabsContent value="performance" className="mt-4"><TesterStats id={a.id} /></TabsContent>
            <TabsContent value="settings" className="mt-4"><TesterForm agent={a} /></TabsContent>
          </Tabs>
        ) : <TargetDashboard a={a} config={(await getAgentConfig(a.id))?.config ?? {}} />}
      </div>
    </>
  );
}
