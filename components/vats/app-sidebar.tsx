'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useTheme } from 'next-themes';
import { LogOut } from 'lucide-react';
import { logout } from '@/lib/server/auth-actions';
import { Activity, AudioLines, Blocks, Lightbulb, Bot, ClipboardList, Cpu, Gauge, Layers, ListChecks, Moon, Play, Plug, Radio, ScrollText, Settings, Siren, Sun, Waypoints } from 'lucide-react';
import {
  Sidebar, SidebarContent, SidebarFooter, SidebarGroup, SidebarGroupContent, SidebarGroupLabel, SidebarHeader,
  SidebarMenu, SidebarMenuBadge, SidebarMenuButton, SidebarMenuItem,
} from '@/components/ui/sidebar';
import { useData } from '@/components/vats/data-context';

const testItems = (runs: { status: string }[], alerts: { state: string }[]) => [
  { href: '/', label: 'Overview', icon: Gauge },
  { href: '/run', label: 'Run test', icon: Play },
  { href: '/runs', label: 'Runs', icon: Activity, badge: runs.filter((r) => ['queued', 'live', 'scoring', 'collecting', 'connecting'].includes(r.status)).length },
  { href: '/batches', label: 'Batches', icon: Layers },
  { href: '/compare', label: 'Compare', icon: Waypoints },
  { href: '/insights', label: 'Insights', icon: Lightbulb },
  { href: '/alerts', label: 'Regressions', icon: Siren, badge: alerts.filter((a) => a.state === 'open').length },
];
const LIBRARY = [
  { href: '/agents', label: 'Agents', icon: Bot },
  { href: '/suites', label: 'Test suites', icon: ListChecks },
  { href: '/sheets', label: 'Scoring sheets', icon: ClipboardList },
];
const OBSERVE = [
  { href: '/traces', label: 'Traces', icon: ScrollText },
  { href: '/rooms', label: 'LiveKit rooms', icon: Radio },
];
const SETTINGS = [
  { href: '/platforms', label: 'Platforms', icon: Plug },
  { href: '/providers', label: 'Scorer models', icon: Cpu },
  { href: '/components', label: 'Components', icon: Blocks },
  { href: '/settings', label: 'Settings', icon: Settings },
];

export function AppSidebar({ user }: { user: { name: string; email: string } }) {
  const path = usePathname();
  const { runs, alerts } = useData();
  const { resolvedTheme, setTheme } = useTheme();
  const active = (href: string) => (href === '/' ? path === '/' : href === '/run' ? path === '/run' : path === href || path.startsWith(`${href}/`));
  const group = (label: string, items: { href: string; label: string; icon: typeof Play; badge?: number }[]) => (
    <SidebarGroup>
      <SidebarGroupLabel>{label}</SidebarGroupLabel>
      <SidebarGroupContent>
        <SidebarMenu>
          {items.map((i) => (
            <SidebarMenuItem key={i.href}>
              <SidebarMenuButton asChild isActive={active(i.href)}>
                <Link href={i.href}><i.icon />{i.label}</Link>
              </SidebarMenuButton>
              {!!i.badge && <SidebarMenuBadge>{i.badge}</SidebarMenuBadge>}
            </SidebarMenuItem>
          ))}
        </SidebarMenu>
      </SidebarGroupContent>
    </SidebarGroup>
  );
  return (
    <Sidebar>
      <SidebarHeader>
        <Link href="/" className="flex items-center gap-2 px-2 py-1.5">
          <span className="grid size-8 place-items-center rounded-md bg-primary text-primary-foreground"><AudioLines className="size-4" /></span>
          <span className="font-heading text-lg font-light">VATS</span>
          <span className="text-xs text-muted-foreground">voice agent tests</span>
        </Link>
      </SidebarHeader>
      <SidebarContent>
        {group('Test', testItems(runs, alerts))}
        {group('Library', LIBRARY)}
        {group('Observe', OBSERVE)}
        {group('Settings', SETTINGS)}
      </SidebarContent>
      <SidebarFooter>
        <SidebarMenu>
          <SidebarMenuItem>
            <SidebarMenuButton onClick={() => setTheme(resolvedTheme === 'dark' ? 'light' : 'dark')}>
              {resolvedTheme === 'dark' ? <Sun /> : <Moon />} {resolvedTheme === 'dark' ? 'Light' : 'Dark'} theme
            </SidebarMenuButton>
          </SidebarMenuItem>
        </SidebarMenu>
        <div className="flex items-center gap-2 rounded-md border px-2 py-1.5">
          <span className="grid size-7 shrink-0 place-items-center rounded-full bg-muted text-xs font-semibold">{user.name.slice(0, 1).toUpperCase()}</span>
          <span className="grid min-w-0 flex-1"><span className="truncate text-sm font-medium">{user.name}</span><span className="truncate text-xs text-muted-foreground">{user.email}</span></span>
          <form action={logout}><button type="submit" aria-label="Sign out" title="Sign out" className="grid size-8 place-items-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground"><LogOut className="size-4" /></button></form>
        </div>
      </SidebarFooter>
    </Sidebar>
  );
}
