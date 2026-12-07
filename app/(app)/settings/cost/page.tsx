import { CostForm } from '@/components/vats/settings-forms';
import { Row, Section } from '@/components/vats/settings-ui';
import { can, requirePage } from '@/lib/server/auth';
import { db } from '@/lib/server/db';
import { PRICE } from '@/lib/pricing';
import { monthSpend, monthStart } from '@/lib/server/runs';
import { setting } from '@/lib/server/settings';

export const metadata = { title: 'Cost · Settings · VATS' };

const usd = (n: number) => `$${n.toFixed(2)}`;

export default async function CostPage() {
  const u = await requirePage('settings', 'read');
  const [cost, spent, start] = await Promise.all([setting('cost'), monthSpend(), monthStart()]);
  const runs = await db.selectFrom('runs').select([(e) => e.fn.countAll<number>().as('n'), (e) => e.fn.count<number>('cost').as('priced')]).where('created_at', '>=', start).executeTakeFirst();
  const cap = cost.monthlyCapUsd;
  return (
    <>
      <Section title="This month" description={`Since ${start.toLocaleDateString('en-US', { month: 'long', day: 'numeric' })}, in the workspace time zone.`}>
        <Row label="Spent" hint="Platform charges for both sides plus the judge's tokens. Runs whose platform reports no price count only their known part.">
          <div className="grid gap-2">
            <span className="text-2xl tabular-nums">{usd(spent)}{cap > 0 && <span className="text-base text-muted-foreground"> of {usd(cap)}</span>}</span>
            {cap > 0 && <div className="h-2 bg-muted" role="progressbar" aria-valuenow={Math.round((spent / cap) * 100)} aria-valuemin={0} aria-valuemax={100} aria-label="Share of the monthly cap used"><div className={spent >= cap ? 'h-full bg-destructive' : 'h-full bg-primary'} style={{ width: `${Math.min(100, (spent / cap) * 100)}%` }} /></div>}
          </div>
        </Row>
        <Row label="Runs"><span className="text-sm">{Number(runs?.n ?? 0)} started · {Number(runs?.priced ?? 0)} priced</span></Row>
      </Section>
      <CostForm cap={cap} prices={cost.prices} canEdit={can(u, 'settings', 'manage')} />
      <Section title="List prices" description="Used for the judge's tokens when you haven't set your own rate. USD per million tokens.">
        <Row label="Built in"><span className="grid gap-0.5 font-mono text-xs">{PRICE.map(([re, i, o]) => <span key={re.source}>{re.source.replace(/\\/g, '')}: in {i}, out {o}</span>)}</span></Row>
      </Section>
    </>
  );
}
