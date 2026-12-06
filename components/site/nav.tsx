'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useTheme } from 'next-themes';
import { Moon, Sun } from 'lucide-react';

/** Nav links with the current page marked (aria-current + underline). */
export function NavLinks({ links, className, item }: { links: string[][]; className?: string; item: string }) {
  const path = usePathname();
  return (
    <nav aria-label="Main" className={className}>
      {links.map(([href, label]) => (
        <Link key={href} href={href} aria-current={path === href || path.startsWith(href + '/') ? 'page' : undefined} className={item}>{label}</Link>
      ))}
    </nav>
  );
}

/** Light / dark switch. The icon shown follows the html.dark class, so there's no flash before hydration. */
export function ThemeToggle() {
  const { resolvedTheme, setTheme } = useTheme();
  return (
    <button type="button" onClick={() => setTheme(resolvedTheme === 'dark' ? 'light' : 'dark')} aria-label="Switch between light and dark theme" title="Switch theme"
      className="grid size-10 cursor-pointer place-items-center text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-2 focus-visible:outline-primary">
      <Moon className="size-[18px] dark:hidden" aria-hidden />
      <Sun className="hidden size-[18px] dark:block" aria-hidden />
    </button>
  );
}

