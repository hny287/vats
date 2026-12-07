import { headers } from 'next/headers';
import { redirect } from 'next/navigation';
import Welcome from '@/app/(site)/welcome/page';
import { SiteShell } from '@/components/site/shell';
import { SidebarInset, SidebarProvider } from '@/components/ui/sidebar';
import { AppSidebar } from '@/components/vats/app-sidebar';
import { currentUser } from '@/lib/server/auth';
import { DataProvider } from '@/components/vats/data-context';
import { listAgents, listAlerts, listConnections, listModels, listNotifications, listRuns, listSheets, listSuites, listVersions, runCoverage } from '@/lib/server/repo';

export const dynamic = 'force-dynamic';

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const user = await currentUser();
  if (!user) {
    if ((await headers()).get('x-vats-home')) return <SiteShell><Welcome /></SiteShell>;  // set by middleware for signed-out '/'
    redirect('/login');
  }
  const [agents, connections, suites, sheets, models, runs, alerts, versions, notifications, coverage] = await Promise.all([listAgents(), listConnections(), listSuites(), listSheets(), listModels(), listRuns(), listAlerts(), listVersions(), listNotifications(), runCoverage()]);
  return (
    <DataProvider value={{ agents, connections, suites, sheets, models, runs, alerts, versions, notifications, coverage }}>
    <SidebarProvider>
      <AppSidebar user={{ name: user.name, email: user.email, permissions: user.permissions }} />
      <SidebarInset>{children}</SidebarInset>
    </SidebarProvider>
    </DataProvider>
  );
}
