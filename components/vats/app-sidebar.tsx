'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useTheme } from 'next-themes';
import { Activity, AudioLines, Blocks, Bot, Bug, ChevronsUpDown, ClipboardList, Cpu, Gauge, Layers, Lightbulb, ListChecks, LogOut, Moon, Play, Plug, Radio, ScrollText, Settings, Siren, Sun, Waypoints } from 'lucide-react';
import { logout } from '@/lib/server/auth-actions';
import { VERSION } from '@/lib/version';
import { bugReportUrl } from '@/lib/report-bug';
import { allows, type Permissions, type Resource } from '@/lib/permissions';
import {
  Sidebar, SidebarContent, SidebarFooter, SidebarGroup, SidebarGroupContent, SidebarGroupLabel, SidebarHeader,
  SidebarMenu, SidebarMenuBadge, SidebarMenuButton, SidebarMenuItem, SidebarRail,
} from '@/components/ui/sidebar';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { AsciiBg } from '@/components/site/ascii-bg';
import { Glass } from '@/components/site/glass';
import { useData } from '@/components/vats/data-context';

type Item = { href: string; label: string; icon: typeof Play; badge?: number };

const LIVE = ['queued', 'preparing', 'connecting', 'live', 'collecting', 'scoring'];
const testItems = (runs: { status: string }[], alerts: { state: string }[]): Item[] => [
  { href: '/', label: 'Overview', icon: Gauge },
  { href: '/runs', label: 'Runs', icon: Activity, badge: runs.filter((r) => LIVE.includes(r.status)).length },
  { href: '/batches', label: 'Batches', icon: Layers },
  { href: '/compare', label: 'Compare', icon: Waypoints },
  { href: '/insights', label: 'Insights', icon: Lightbulb },
  { href: '/alerts', label: 'Regressions', icon: Siren, badge: alerts.filter((a) => a.state === 'open').length },
];
const LIBRARY: Item[] = [
  { href: '/agents', label: 'Agents', icon: Bot },
  { href: '/suites', label: 'Test suites', icon: ListChecks },
  { href: '/sheets', label: 'Scoring sheets', icon: ClipboardList },
];
const OBSERVE: Item[] = [
  { href: '/traces', label: 'Traces', icon: ScrollText },
  { href: '/rooms', label: 'LiveKit rooms', icon: Radio },
];
const SETUP: Item[] = [
  { href: '/platforms', label: 'Platforms', icon: Plug },
  { href: '/providers', label: 'Scorer models', icon: Cpu },
  { href: '/components', label: 'Components', icon: Blocks },
  { href: '/settings', label: 'Settings', icon: Settings },
];

// What each page needs (same as the page's own requirePage check); links you can't open are hidden.
const NEEDS: Record<string, [Resource, string]> = {
  '/runs': ['run', 'read'], '/batches': ['batch', 'read'], '/compare': ['run', 'read'], '/insights': ['run', 'read'], '/alerts': ['alert', 'read'],
  '/agents': ['agent', 'read'], '/suites': ['suite', 'read'], '/sheets': ['sheet', 'read'], '/traces': ['run', 'read'], '/rooms': ['run', 'read'],
  '/platforms': ['connection', 'read'], '/providers': ['model', 'read'], '/components': ['component', 'manage'],
};

export function AppSidebar({ user }: { user: { name: string; email: string; permissions: Permissions } }) {
  const path = usePathname();
  const { runs, alerts } = useData();
  const { resolvedTheme, setTheme } = useTheme();
  const active = (href: string) => (href === '/' ? path === '/' : path === href || path.startsWith(`${href}/`));
  const group = (label: string, items: Item[]) => (
    <SidebarGroup className="py-1">
      <SidebarGroupLabel className="mb-1">{label}</SidebarGroupLabel>
      <SidebarGroupContent>
        <SidebarMenu className="gap-1">
          {items.filter((i) => !NEEDS[i.href] || allows(user.permissions, ...NEEDS[i.href])).map((i) => (
            <SidebarMenuItem key={i.href}>
              <SidebarMenuButton asChild isActive={active(i.href)} tooltip={i.label} className="h-9">
                <Link href={i.href}><i.icon />{i.label}</Link>
              </SidebarMenuButton>
              {!!i.badge && <SidebarMenuBadge className="rounded-full bg-primary px-1.5 text-[11px] text-primary-foreground">{i.badge}</SidebarMenuBadge>}
            </SidebarMenuItem>
          ))}
        </SidebarMenu>
      </SidebarGroupContent>
    </SidebarGroup>
  );

  return (
    // Inset shell: the sidebar sits on a tinted frame with the ASCII glow rising behind its lower half; pages float on it.
    <Sidebar variant="inset" collapsible="icon" className="[&_[data-sidebar=sidebar]]:relative [&_[data-sidebar=sidebar]]:isolate [&_[data-sidebar=sidebar]]:overflow-hidden [&_[data-sidebar=sidebar]]:bg-transparent">
      {/* the shell animation: an ASCII glow filling the bottom of the sidebar behind the user card, fading out upwards */}
      <AsciiBg variant="shell" className="top-auto h-[clamp(120px,calc(100svh-760px),480px)] [mask-image:linear-gradient(to_bottom,transparent,rgba(0,0,0,0.6)_40%,black_70%)]" />
      <SidebarHeader className="gap-4 p-3 pb-2">
        <Link href="/" className="flex h-10 items-center gap-2.5 px-1.5">
          <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-primary text-primary-foreground"><AudioLines className="size-4" /></span>
          <span className="font-heading text-xl font-semibold tracking-[-0.01em] group-data-[collapsible=icon]:hidden">VATS</span>
          <span className="ml-auto rounded-full bg-muted px-2 py-0.5 font-mono text-[11px] text-muted-foreground group-data-[collapsible=icon]:hidden" title="VATS version">v{VERSION}</span>
        </Link>
        <SidebarMenu>
          <SidebarMenuItem>
            <SidebarMenuButton asChild tooltip="Run test" isActive={path === '/run'}
              className="h-10 bg-primary font-medium text-primary-foreground shadow-sm hover:bg-[#0050e6] hover:text-primary-foreground data-active:bg-[#0050e6] data-active:text-primary-foreground">
              <Link href="/run"><Play className="fill-current" />Run test</Link>
            </SidebarMenuButton>
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarHeader>

      <SidebarContent className="gap-3 px-1">
        {group('Test', testItems(runs, alerts))}
        {group('Library', LIBRARY)}
        {group('Observe', OBSERVE)}
        {group('Setup', SETUP)}
      </SidebarContent>

      <SidebarFooter className="p-3">
        <SidebarMenu>
          <SidebarMenuItem>
            <Glass radius={10}>
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <SidebarMenuButton size="lg" tooltip={user.name} className="bg-transparent hover:bg-background/40 data-[state=open]:bg-background/50">
                  <span className="grid size-8 shrink-0 place-items-center rounded-full bg-primary/10 text-sm font-semibold text-primary">{user.name.slice(0, 1).toUpperCase()}</span>
                  <span className="grid min-w-0 flex-1 leading-tight"><span className="truncate text-sm font-medium">{user.name}</span><span className="truncate text-xs text-muted-foreground">{user.email}</span></span>
                  <ChevronsUpDown className="ml-auto size-4 text-muted-foreground" />
                </SidebarMenuButton>
              </DropdownMenuTrigger>
              <DropdownMenuContent side="top" align="start" className="w-(--radix-dropdown-menu-trigger-width) min-w-56">
                <DropdownMenuLabel className="font-normal"><span className="block text-sm font-medium">{user.name}</span><span className="block text-xs text-muted-foreground">{user.email}</span></DropdownMenuLabel>
                <DropdownMenuSeparator />
                <DropdownMenuItem onSelect={() => setTheme(resolvedTheme === 'dark' ? 'light' : 'dark')}>
                  {resolvedTheme === 'dark' ? <Sun /> : <Moon />} {resolvedTheme === 'dark' ? 'Light' : 'Dark'} theme
                </DropdownMenuItem>
                <DropdownMenuItem asChild><Link href="/settings"><Settings /> Settings</Link></DropdownMenuItem>
                {/* GitHub's bug form, filled in with the version (and the run, on a run page). Needs a GitHub account to submit. */}
                <DropdownMenuItem asChild><a href={bugReportUrl({ runId: path.match(/^\/runs\/([0-9a-f-]{36})/)?.[1] })} target="_blank" rel="noopener noreferrer"><Bug /> Report a bug</a></DropdownMenuItem>
                <DropdownMenuSeparator />
                <form action={logout}>
                  <DropdownMenuItem asChild><button type="submit" className="w-full"><LogOut /> Sign out</button></DropdownMenuItem>
                </form>
              </DropdownMenuContent>
            </DropdownMenu>
            </Glass>
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarFooter>
      <SidebarRail />
    </Sidebar>
  );
}
