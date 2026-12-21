import Link from 'next/link';
import { ArrowRight, AudioLines, Menu } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { NavLinks, ThemeToggle } from './nav';
import { AsciiBg } from './ascii-bg';
import { SITE_THEME } from './style';
import { CopyButton } from './copy-button';
import { VERSION } from '@/lib/version';
import { bugReportUrl } from '@/lib/report-bug';


const nav = [['/product', 'Product'], ['/#tour', 'Demo'], ['/use-cases', 'Use cases'], ['/integrations', 'Integrations'], ['/docs', 'Docs'], ['/security', 'Security'], ['/faq', 'FAQ']];

export function SiteShell({ children }: { children: React.ReactNode }) {
  return (
    <div className={SITE_THEME}>
      <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-2 focus:z-20 focus:bg-primary focus:px-4 focus:py-3 focus:text-primary-foreground">Skip to content</a>
      <header className="sticky top-0 z-10 border-b bg-background">
        <div className="mx-auto flex h-12 max-w-7xl items-center gap-8 px-6">
          <Link href="/" className="flex items-center gap-2 font-medium"><AudioLines className="size-5 text-primary" aria-hidden /> VATS</Link>
          <NavLinks links={nav} className="hidden h-full flex-1 gap-6 text-sm lg:flex" item="flex items-center border-b-2 border-transparent text-muted-foreground transition-colors hover:text-foreground aria-[current=page]:border-primary aria-[current=page]:text-foreground" />
          <div className="ml-auto flex items-center gap-1 lg:ml-0"><ThemeToggle /><Button asChild size="sm"><Link href="/get-started">Get started <ArrowRight data-icon="inline-end" /></Link></Button></div>
          {/* ponytail: native <details> menu on mobile, no JS */}
          <details className="relative lg:hidden">
            <summary className="grid size-10 cursor-pointer list-none place-items-center" aria-label="Menu"><Menu className="size-5" /></summary>
            <nav aria-label="Mobile" className="absolute right-0 top-11 grid w-48 border bg-background rounded-[10px]">
              {nav.map(([href, label]) => <Link key={href} href={href} className="px-4 py-3 text-sm hover:bg-accent">{label}</Link>)}
              <Link href="/get-started" className="border-t px-4 py-3 text-sm font-medium text-primary hover:bg-accent">Get started</Link>
            </nav>
          </details>
        </div>
      </header>

      <main id="main">{children}</main>

      <footer className="relative isolate overflow-hidden bg-[#0b0d12] text-white dark:border-t dark:border-white/15">
        <AsciiBg variant="footer" className="[mask-image:linear-gradient(to_left,black_45%,rgba(0,0,0,0.25)_85%,transparent)]" />
        <div className="mx-auto max-w-7xl px-6 py-12">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <p className="text-2xl font-light">Ready to run a simulation?</p>
            <Button asChild><Link href="/get-started">Get started <ArrowRight data-icon="inline-end" /></Link></Button>
          </div>
          <div className="mt-12 flex flex-wrap justify-between gap-4 border-t border-white/15 pt-6 text-sm text-white/70">
            <span>VATS · Voice Agent Test Simulator · <Link href="/get-started" className="font-mono hover:text-white">v{VERSION}</Link> · <a href="https://github.com/hny287/vats" target="_blank" rel="noopener noreferrer" className="hover:text-white">GitHub</a> · <a href={bugReportUrl()} target="_blank" rel="noopener noreferrer" className="hover:text-white">Report a bug</a> · GPL-3.0</span>
            <nav aria-label="Footer" className="flex flex-wrap gap-6">
              {nav.map(([href, label]) => <Link key={href} href={href} className="hover:text-white">{label}</Link>)}
            </nav>
          </div>
        </div>
      </footer>
    </div>
  );
}

export function PageHead({ eyebrow, title, children }: { eyebrow: string; title: string; children?: React.ReactNode }) {
  return (
    <div className="relative isolate overflow-hidden border-b">
      <AsciiBg variant="band" className="[mask-image:linear-gradient(to_bottom,rgba(0,0,0,0.2)_0%,black_70%)] md:[mask-image:linear-gradient(to_left,black_25%,rgba(0,0,0,0.15)_70%,transparent_95%)]" />
      <section className="mx-auto max-w-7xl px-6 pb-16 pt-20">
        <p className="text-xs text-muted-foreground">{eyebrow}</p>
        <h1 className="mt-4 max-w-4xl text-5xl font-light leading-[1.1]">{title}</h1>
        {children && <div className="mt-6 max-w-2xl text-lg text-muted-foreground">{children}</div>}
      </section>
    </div>
  );
}

export function Section({ id, title, intro, children }: { id?: string; title: string; intro?: React.ReactNode; children: React.ReactNode }) {
  return (
    <section id={id} className="scroll-mt-12 border-t">
      <div className="mx-auto max-w-7xl px-6 py-20">
        <h2 className="text-3xl font-light">{title}</h2>
        {intro && <p className="mt-4 max-w-2xl text-muted-foreground">{intro}</p>}
        <div className="mt-10">{children}</div>
      </div>
    </section>
  );
}

/** Hairline grid of tiles: [title, body]. */
export function Tiles({ items, cols = 'sm:grid-cols-2 lg:grid-cols-3' }: { items: [string, React.ReactNode][]; cols?: string }) {
  return (
    <div className={`grid gap-px border bg-border ${cols}`}>
      {items.map(([t, d]) => (
        <div key={t} className="bg-background p-6">
          <h3 className="text-xl">{t}</h3>
          <div className="mt-3 text-sm text-muted-foreground">{d}</div>
        </div>
      ))}
    </div>
  );
}

export function Code({ children }: { children: string }) {
  return (
    <div className="relative">
      <pre className="overflow-x-auto rounded-[10px] bg-[#0b0d12] p-6 pr-24 font-mono whitespace-pre-wrap break-words text-sm leading-relaxed text-[#f4f4f4] dark:border dark:border-white/15"><code>{children}</code></pre>
      <CopyButton text={children} />
    </div>
  );
}
