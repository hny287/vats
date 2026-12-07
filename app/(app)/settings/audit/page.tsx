import Link from 'next/link';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Section } from '@/components/vats/settings-ui';
import { requirePage } from '@/lib/server/auth';
import { db } from '@/lib/server/db';
import { displayTz } from '@/lib/server/settings';

export const metadata = { title: 'Audit log · Settings · VATS' };
const PAGE = 100;

export default async function AuditPage({ searchParams }: { searchParams: Promise<{ q?: string; before?: string }> }) {
  await requirePage('audit', 'read');
  const { q = '', before } = await searchParams;
  let query = db.selectFrom('audit_log').selectAll().orderBy('id', 'desc').limit(PAGE + 1);
  const term = q.trim().slice(0, 100);
  if (term) query = query.where((e) => e.or(['actor', 'action', 'target', 'ip'].map((c) => e(c as 'actor', 'ilike', `%${term.replace(/[\\%_]/g, (m) => `\\${m}`)}%`))));
  if (before && /^\d+$/.test(before)) query = query.where('id', '<', before);
  const rows = await query.execute();
  const more = rows.length > PAGE, shown = rows.slice(0, PAGE);
  const fmt = (d: Date | string) => new Date(d).toLocaleString('en-US', { timeZone: displayTz(), dateStyle: 'medium', timeStyle: 'medium' });
  return (
    <Section title="Audit log" description="Who changed people, roles, keys, settings, connections, agents, suites, sheets, schedules and runs, plus every sign-in and failed sign-in. Kept until the runs retention would remove it; never editable."
      footer={<div className="flex w-full items-center justify-between gap-2 text-sm text-muted-foreground"><span>{shown.length ? `Showing ${shown.length}${more ? '+' : ''}` : 'Nothing yet'}</span>
        <div className="flex gap-2">{before && <Button asChild variant="outline" size="sm"><Link href={`/settings/audit${term ? `?q=${encodeURIComponent(term)}` : ''}`}>Newest</Link></Button>}
          {more && <Button asChild variant="outline" size="sm"><Link href={`/settings/audit?${new URLSearchParams({ ...(term ? { q: term } : {}), before: String(shown[shown.length - 1].id) })}`}>Older</Link></Button>}</div></div>}>
      <form className="flex gap-2 px-6 py-4" action="/settings/audit">
        <Input name="q" defaultValue={term} placeholder="Search by person, action, item or address" aria-label="Search the audit log" />
        <Button type="submit" variant="outline">Search</Button>
      </form>
      <Table>
        <TableHeader><TableRow><TableHead className="pl-6">When</TableHead><TableHead>Who</TableHead><TableHead>What</TableHead><TableHead className="pr-6">From</TableHead></TableRow></TableHeader>
        <TableBody>
          {shown.length === 0 && <TableRow><TableCell colSpan={4} className="py-10 text-center text-muted-foreground">{term ? 'Nothing matches.' : 'Nothing recorded yet.'}</TableCell></TableRow>}
          {shown.map((r) => (
            <TableRow key={r.id}>
              <TableCell className="pl-6 align-top text-xs whitespace-nowrap text-muted-foreground">{fmt(r.at)}</TableCell>
              <TableCell className="align-top text-sm">{r.actor}</TableCell>
              <TableCell className="align-top text-sm whitespace-normal"><span className="block">{r.target}</span><span className="font-mono text-xs text-muted-foreground">{r.action}</span></TableCell>
              <TableCell className="pr-6 align-top font-mono text-xs text-muted-foreground">{r.ip ?? ''}</TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </Section>
  );
}
