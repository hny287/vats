'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { ArrowLeft, ArrowRight } from 'lucide-react';

type Tree = { group: string; pages: [string, string][] }[];

export function DocsSidebar({ tree }: { tree: Tree }) {
  const path = usePathname();
  return (
    <nav aria-label="Documentation" className="grid gap-8 text-sm">
      {tree.map((g) => (
        <div key={g.group}>
          <p className="mb-2 text-xs text-muted-foreground">{g.group}</p>
          <ul className="grid border-l">
            {g.pages.map(([href, label]) => (
              <li key={href}>
                <Link href={href} aria-current={path === href ? 'page' : undefined} className="-ml-px block border-l-2 border-transparent py-1.5 pl-4 text-muted-foreground hover:text-foreground aria-[current=page]:border-primary aria-[current=page]:text-foreground">{label}</Link>
              </li>
            ))}
          </ul>
        </div>
      ))}
    </nav>
  );
}

/** Previous / next page, in sidebar order. */
export function DocsPager({ tree }: { tree: Tree }) {
  const path = usePathname();
  const flat = tree.flatMap((g) => g.pages);
  const i = flat.findIndex(([h]) => h === path);
  if (i < 0) return null;
  const prev = flat[i - 1], next = flat[i + 1];
  return (
    <div className="mt-20 grid gap-px border bg-border sm:grid-cols-2 rounded-[10px] overflow-hidden">
      {prev ? <Link href={prev[0]} className="bg-background p-5 hover:bg-muted"><span className="flex items-center gap-1 text-xs text-muted-foreground"><ArrowLeft className="size-3" /> Previous</span><span className="mt-1 block">{prev[1]}</span></Link> : <span className="hidden bg-background sm:block" />}
      {next && <Link href={next[0]} className="bg-background p-5 text-right hover:bg-muted"><span className="flex items-center justify-end gap-1 text-xs text-muted-foreground">Next <ArrowRight className="size-3" /></span><span className="mt-1 block">{next[1]}</span></Link>}
    </div>
  );
}
