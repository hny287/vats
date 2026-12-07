'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { cn } from '@/lib/utils';

export type NavGroup = { label: string; items: { href: string; label: string }[] };

/** Settings sections: a grouped list on the left on desktop, one scrolling row on phones. */
export function SettingsNav({ groups }: { groups: NavGroup[] }) {
  const path = usePathname();
  return (
    <nav aria-label="Settings sections" className="md:sticky md:top-6 md:self-start">
      <div className="-mx-4 flex gap-1 overflow-x-auto px-4 pb-1 md:mx-0 md:grid md:gap-6 md:overflow-visible md:px-0">
        {groups.map((g) => (
          <div key={g.label} className="flex gap-1 md:grid">
            <span className="hidden px-3 pb-1 text-xs font-medium tracking-wide text-muted-foreground uppercase md:block">{g.label}</span>
            {g.items.map((i) => {
              const on = path === i.href;
              return (
                <Link key={i.href} href={i.href} aria-current={on ? 'page' : undefined}
                  className={cn('border-b-2 px-3 py-2 text-sm whitespace-nowrap transition-colors md:border-b-0 md:border-l-2',
                    on ? 'border-primary font-medium text-foreground md:bg-muted' : 'border-transparent text-muted-foreground hover:bg-muted/60 hover:text-foreground')}>
                  {i.label}
                </Link>
              );
            })}
          </div>
        ))}
      </div>
    </nav>
  );
}
