import { headers } from 'next/headers';
import { redirect } from 'next/navigation';
import Welcome from '@/app/(site)/welcome/page';
import { SiteShell } from '@/components/site/shell';
import { SidebarInset, SidebarProvider } from '@/components/ui/sidebar';
import { AppSidebar } from '@/components/vats/app-sidebar';
import { currentUser, mustEnroll2fa } from '@/lib/server/auth';
import { setting, workspaceTz } from '@/lib/server/settings';
import { DataProvider } from '@/components/vats/data-context';
import { listAgents, listAlerts, listConnections, listModels, listNotifications, listRuns, listSheets, listSuites, listVersions, runCoverage } from '@/lib/server/repo';

export const dynamic = 'force-dynamic';

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const user = await currentUser();
  if (!user) {
    if ((await headers()).get('x-vats-home')) return <SiteShell><Welcome /></SiteShell>;  // set by middleware for signed-out '/'
    redirect('/login');
  }
  // Two-factor required and not set up yet: the account page is the only one open (path set by middleware).
  if (await mustEnroll2fa(user) && (await headers()).get('x-vats-path') !== '/settings/account') redirect('/settings/account?required=2fa');
  const timeZone = await workspaceTz(); // before the lists below, which format dates in it
  const [agents, connections, suites, sheets, models, runs, alerts, versions, notifications, coverage, defaults, rooms] = await Promise.all([listAgents(), listConnections(), listSuites(), listSheets(), listModels(), listRuns(), listAlerts(), listVersions(), listNotifications(), runCoverage(), setting('run_defaults'), setting('rooms')]);
  const limits = { concurrency: defaults.concurrency, maxRooms: rooms.maxRooms, maxMinutes: defaults.maxMinutes };
  return (
    <DataProvider value={{ agents, connections, suites, sheets, models, runs, alerts, versions, notifications, coverage, timeZone, limits }}>
    <SidebarProvider>
      <AppSidebar user={{ name: user.name, email: user.email, permissions: user.permissions }} />
      <SidebarInset>{children}</SidebarInset>
    </SidebarProvider>
    </DataProvider>
  );
}
