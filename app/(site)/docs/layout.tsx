import { DOCS } from '@/components/site/docs';
import { DocsPager, DocsSidebar } from '@/components/site/docs-nav';
import { AsciiBg } from '@/components/site/ascii-bg';
import { VERSION } from '@/lib/version';

export default function DocsLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
    <div className="relative isolate overflow-hidden border-b">
      <AsciiBg variant="band" className="[mask-image:linear-gradient(to_left,black_25%,rgba(0,0,0,0.15)_70%,transparent_95%)]" />
      <div className="mx-auto max-w-7xl px-6 py-10">
        <p className="text-sm text-primary">Documentation <span className="ml-2 rounded-full bg-primary/10 px-2 py-0.5 font-mono text-xs">v{VERSION}</span></p>
        <p className="mt-2 max-w-2xl text-2xl font-light">Self-host VATS, connect your platforms and extend it.</p>
      </div>
    </div>
    <div className="mx-auto grid max-w-7xl gap-10 px-6 py-12 lg:grid-cols-[15rem_1fr]">
      <aside className="lg:sticky lg:top-16 lg:max-h-[calc(100dvh-5rem)] lg:self-start lg:overflow-y-auto">
        {/* phones: collapsible; desktop: always open */}
        <details className="border lg:hidden rounded-[10px] overflow-hidden">
          <summary className="cursor-pointer px-4 py-3 text-sm">Documentation menu</summary>
          <div className="border-t p-4"><DocsSidebar tree={DOCS} /></div>
        </details>
        <div className="hidden lg:block"><DocsSidebar tree={DOCS} /></div>
      </aside>
      <article className="min-w-0 max-w-3xl">
        {children}
        <DocsPager tree={DOCS} />
      </article>
    </div>
    </>
  );
}
