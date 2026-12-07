import { PageHeader } from '@/components/vats/page-header';
import { SettingsNav } from '@/components/vats/settings-nav';
import { can, requireUser } from '@/lib/server/auth';
import { navGroups } from './sections';

export default async function SettingsLayout({ children }: { children: React.ReactNode }) {
  const u = await requireUser();
  return (
    <>
      <PageHeader title="Settings" description="Your account, the workspace, integrations and where data lives." />
      <div className="grid gap-6 p-4 md:grid-cols-[13rem_minmax(0,1fr)] md:gap-10 md:p-8">
        <SettingsNav groups={navGroups((need) => !need || can(u, ...need))} />
        <div className="grid max-w-4xl content-start gap-6">{children}</div>
      </div>
    </>
  );
}
