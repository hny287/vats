'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Activity, Bell, Bot, ClipboardList, Cpu, Gauge, Layers, ListChecks, Play, Plug, Radio, Search, Settings, Siren, Waypoints } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { CommandDialog, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList, CommandSeparator } from '@/components/ui/command';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { cn } from '@/lib/utils';
import { useData } from '@/components/vats/data-context';

const PAGES = [
  { href: '/', label: 'Overview', icon: Gauge }, { href: '/run', label: 'Run test', icon: Play }, { href: '/runs', label: 'Runs', icon: Activity },
  { href: '/compare', label: 'Compare runs', icon: Waypoints }, { href: '/insights', label: 'Insights', icon: Gauge }, { href: '/batches', label: 'Batches', icon: Layers }, { href: '/alerts', label: 'Regressions', icon: Siren },
  { href: '/agents', label: 'Agents', icon: Bot }, { href: '/suites', label: 'Test suites', icon: ListChecks }, { href: '/sheets', label: 'Scoring sheets', icon: ClipboardList },
  { href: '/traces', label: 'Traces', icon: Activity }, { href: '/rooms', label: 'LiveKit rooms', icon: Radio }, { href: '/platforms', label: 'Platforms', icon: Plug },
  { href: '/providers', label: 'Scorer models', icon: Cpu }, { href: '/components', label: 'Components', icon: Layers }, { href: '/settings', label: 'Settings', icon: Settings },
];

export function TopActions() {
  const { agents: AGENTS, suites: SUITES, sheets: SHEETS, runs: ALL_RUNS, agent, notifications } = useData();
  const targetName = (id: string) => agent(id).name;
  const [open, setOpen] = useState(false);
  const router = useRouter();
  // Unread = newer than the last time you opened the bell; remembered in this browser only.
  const [seen, setSeen] = useState(0);
  useEffect(() => { try { setSeen(Number(localStorage.getItem('vats.notifications.seen') ?? 0)); } catch {} }, []);
  const markSeen = () => { const t = Date.now(); setSeen(t); try { localStorage.setItem('vats.notifications.seen', String(t)); } catch {} };
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'k' && (e.metaKey || e.ctrlKey)) { e.preventDefault(); setOpen((o) => !o); } };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);
  const go = (href: string) => { setOpen(false); router.push(href); };
  const NOTIFICATIONS = notifications;
  const unread = NOTIFICATIONS.filter((n) => n.at > seen).length;
  const agoOf = (t: number) => { const m = Math.max(0, Math.round((Date.now() - t) / 60000)); return m < 1 ? 'just now' : m < 60 ? `${m} min ago` : m < 1440 ? `${Math.floor(m / 60)} h ago` : `${Math.floor(m / 1440)} d ago`; };

  return (
    <div className="ml-auto flex items-center gap-1">
      <Button variant="ghost" size="sm" className="carbon-field hidden w-56 justify-between text-muted-foreground sm:flex" onClick={() => setOpen(true)}>
        <span className="flex items-center gap-2"><Search className="size-4" /> Search</span><kbd className="rounded border px-1.5 font-mono text-[10px]">⌘K</kbd>
      </Button>
      <Button variant="ghost" size="icon" className="sm:hidden" aria-label="Search" onClick={() => setOpen(true)}><Search /></Button>
      <Popover>
        <PopoverTrigger asChild>
          <Button variant="ghost" size="icon" aria-label={`Notifications, ${unread} unread`} className="relative">
            <Bell />{unread > 0 && <span className="absolute top-1.5 right-1.5 size-2 rounded-full bg-destructive" />}
          </Button>
        </PopoverTrigger>
        <PopoverContent align="end" className="w-80 p-0">
          <div className="flex items-center justify-between border-b px-4 py-3"><span className="font-semibold">Notifications</span><Button variant="link" size="sm" className="h-auto p-0" onClick={markSeen}>Mark all read</Button></div>
          <ul className="max-h-80 overflow-auto">
            {NOTIFICATIONS.length === 0 && <li className="px-4 py-6 text-center text-sm text-muted-foreground">Nothing yet. Finished runs, regressions and failing connections show up here.</li>}
            {NOTIFICATIONS.map((n) => (
              <li key={n.id}>
                <Link href={n.href} className="flex gap-3 px-4 py-3 hover:bg-muted">
                  <span className={cn('mt-1.5 size-2 shrink-0 rounded-full', n.at > seen ? 'bg-primary' : 'bg-transparent')} />
                  <span className="grid gap-0.5"><span className="text-sm font-medium">{n.title}</span><span className="text-xs text-muted-foreground">{n.detail} · {agoOf(n.at)}</span></span>
                </Link>
              </li>
            ))}
          </ul>
        </PopoverContent>
      </Popover>
      <CommandDialog open={open} onOpenChange={setOpen}>
        <CommandInput placeholder="Search runs, agents, suites, pages…" />
        <CommandList>
          <CommandEmpty>Nothing matches.</CommandEmpty>
          <CommandGroup heading="Pages">{PAGES.map((p) => <CommandItem key={p.href} onSelect={() => go(p.href)}><p.icon /> {p.label}</CommandItem>)}</CommandGroup>
          <CommandSeparator />
          <CommandGroup heading="Agents">{AGENTS.map((a) => <CommandItem key={a.id} value={`agent ${a.name}`} onSelect={() => go(`/agents/${a.id}`)}><Bot /> {a.name} <span className="ml-auto text-xs text-muted-foreground">{a.role}</span></CommandItem>)}</CommandGroup>
          <CommandGroup heading="Suites and sheets">
            {SUITES.map((s) => <CommandItem key={s.id} value={`suite ${s.name}`} onSelect={() => go(`/suites/${s.id}`)}><ListChecks /> {s.name}</CommandItem>)}
            {SHEETS.map((s) => <CommandItem key={s.id} value={`sheet ${s.name}`} onSelect={() => go(`/sheets/${s.id}`)}><ClipboardList /> {s.name}</CommandItem>)}
          </CommandGroup>
          <CommandGroup heading="Recent runs">{ALL_RUNS.slice(0, 8).map((r) => <CommandItem key={r.id} value={`run ${r.id} ${targetName(r.target)}`} onSelect={() => go(`/runs/${r.id}`)}><Activity /> <span className="font-mono">{r.id.slice(0, 8)}</span> {targetName(r.target)} <span className="ml-auto text-xs text-muted-foreground">{r.score ?? r.status}</span></CommandItem>)}</CommandGroup>
        </CommandList>
      </CommandDialog>
    </div>
  );
}
