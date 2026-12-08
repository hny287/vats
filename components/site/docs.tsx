import { CopyButton } from './copy-button';
import { Info, TriangleAlert } from 'lucide-react';

/** The docs tree. Order here is the reading order (sidebar and prev/next). */
export const DOCS: { group: string; pages: [string, string][] }[] = [
  { group: 'Getting started', pages: [['/docs', 'Introduction'], ['/docs/quickstart', 'Quickstart'], ['/docs/testers', 'Tester agents']] },
  { group: 'Self-hosting', pages: [['/docs/install', 'Installation'], ['/docs/configuration', 'Configuration'], ['/docs/deploy', 'Production deployment'], ['/docs/upgrading', 'Upgrades and backups'], ['/docs/privacy', 'Privacy and your data']] },
  { group: 'How it works', pages: [['/docs/architecture', 'Architecture'], ['/docs/runs', 'Run lifecycle'], ['/docs/measurement', 'Measurement'], ['/docs/scoring', 'Scoring and judging']] },
  { group: 'Integrations', pages: [['/docs/platforms', 'Voice platforms'], ['/docs/custom-agent', 'Custom WebSocket agents'], ['/docs/models', 'LLM and STT providers'], ['/docs/extending', 'Writing an adapter']] },
  { group: 'Reference', pages: [['/docs/api', 'REST API'], ['/docs/webhooks', 'Webhooks and notifications'], ['/docs/cli', 'Scripts and CLI'], ['/docs/data-model', 'Data model'], ['/docs/troubleshooting', 'Troubleshooting']] },
];

export function DocTitle({ title, children }: { title: string; children?: React.ReactNode }) {
  return (
    <header className="mb-10 border-b pb-8">
      <h1 className="text-4xl font-light leading-tight">{title}</h1>
      {children && <p className="mt-4 text-lg text-muted-foreground">{children}</p>}
    </header>
  );
}

const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

export function H2({ children, id }: { children: string; id?: string }) {
  const i = id ?? slug(children);
  return <h2 id={i} className="group mt-14 scroll-mt-16 text-2xl font-light first:mt-0"><a href={`#${i}`} className="hover:underline">{children}</a></h2>;
}
export function H3({ children }: { children: string }) {
  return <h3 id={slug(children)} className="mt-8 scroll-mt-16 text-lg">{children}</h3>;
}
export function P({ children }: { children: React.ReactNode }) {
  return <p className="mt-4 leading-7 text-foreground">{children}</p>;
}
export function C({ children }: { children: React.ReactNode }) {
  return <code className="bg-muted px-1.5 py-0.5 font-mono text-[0.85em]">{children}</code>;
}
export function Pre({ children, title }: { children: string; title?: string }) {
  return (
    <figure className="mt-5 overflow-hidden rounded-[10px]">
      {title && <figcaption className="border border-b-0 bg-muted px-4 py-2 font-mono text-xs text-muted-foreground rounded-[10px] overflow-hidden">{title}</figcaption>}
      <div className="relative">
        <pre className="overflow-x-auto bg-[#0b0d12] p-5 pr-24 font-mono whitespace-pre-wrap break-words text-[13px] leading-relaxed text-[#f4f4f4] dark:border dark:border-white/15"><code>{children}</code></pre>
        <CopyButton text={children} />
      </div>
    </figure>
  );
}
export function UL({ items }: { items: React.ReactNode[] }) {
  return <ul className="mt-4 grid list-disc gap-2 pl-5 leading-7 text-foreground marker:text-muted-foreground">{items.map((x, i) => <li key={i}>{x}</li>)}</ul>;
}
export function Steps({ items }: { items: [string, React.ReactNode][] }) {
  return (
    <ol className="mt-6 grid gap-8">
      {items.map(([t, body], i) => (
        <li key={t} className="grid grid-cols-[2rem_1fr] gap-3">
          <span className="font-mono text-sm leading-7 text-primary">{i + 1}.</span>
          <div><p className="leading-7">{t}</p><div className="text-foreground">{body}</div></div>
        </li>
      ))}
    </ol>
  );
}
export function Table({ head, rows }: { head: string[]; rows: React.ReactNode[][] }) {
  return (
    <div className="mt-5 overflow-x-auto border rounded-[10px]">
      <table className="w-full text-sm">
        <thead className="bg-muted text-left"><tr>{head.map((h) => <th key={h} className="px-4 py-2.5 font-normal text-muted-foreground">{h}</th>)}</tr></thead>
        <tbody>{rows.map((r, i) => <tr key={i} className="border-t align-top">{r.map((c, j) => <td key={j} className="px-4 py-3 leading-6">{c}</td>)}</tr>)}</tbody>
      </table>
    </div>
  );
}
export function Note({ children, warn }: { children: React.ReactNode; warn?: boolean }) {
  const Icon = warn ? TriangleAlert : Info;
  return (
    <div className={`mt-5 flex gap-3 rounded-[10px] p-4 text-sm leading-6 ${warn ? 'bg-warn/10' : 'bg-muted'}`}>
      <Icon className={`mt-0.5 size-4 shrink-0 ${warn ? 'text-warn' : 'text-primary'}`} aria-hidden />
      <div>{children}</div>
    </div>
  );
}
