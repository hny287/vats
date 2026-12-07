import Link from 'next/link';
import { ScoringForm } from '@/components/vats/settings-forms';
import { Row, Section } from '@/components/vats/settings-ui';
import { can, requirePage } from '@/lib/server/auth';
import { db } from '@/lib/server/db';
import { setting } from '@/lib/server/settings';

export const metadata = { title: 'Scoring · Settings · VATS' };

const link = 'text-primary underline-offset-4 hover:underline';

export default async function ScoringPage() {
  const u = await requirePage('settings', 'read');
  const [sc, defaults, open, rules] = await Promise.all([
    setting('scoring'),
    db.selectFrom('components').select(['kind', 'adapter']).where('is_default', '=', true).where('kind', 'in', ['llm', 'stt', 'vad']).execute(),
    db.selectFrom('reviews').select((e) => e.fn.countAll<number>().as('n')).where('decision', 'is', null).executeTakeFirst(),
    db.selectFrom('alert_rules').select((e) => e.fn.countAll<number>().as('n')).where('enabled', '=', true).executeTakeFirst(),
  ]);
  const d = (k: string) => defaults.find((x) => x.kind === k)?.adapter ?? 'not set';
  return (
    <>
      <ScoringForm sc={sc} canEdit={can(u, 'settings', 'manage')} />
      <Section title="What scores runs" description="Chosen elsewhere; shown here so it's all in one place.">
        <Row label="Judge model" hint="The default LLM that scores every criterion. A sheet can name its own."><span className="text-sm">{d('llm')} · <Link href="/components#llm" className={link}>change in Components</Link></span></Row>
        <Row label="Speech to text" hint="Used when a sheet transcribes the recording itself instead of using the platform's transcript."><span className="text-sm">{d('stt')} · <Link href="/components#stt" className={link}>change in Components</Link></span></Row>
        <Row label="Voice activity detection" hint="Finds who spoke when, for latency and talk-over."><span className="text-sm">{d('vad')} · <Link href="/components#vad" className={link}>change in Components</Link></span></Row>
        <Row label="Review queue"><span className="text-sm">{Number(open?.n ?? 0)} waiting · <Link href="/insights" className={link}>open Insights</Link></span></Row>
        <Row label="Regression rules"><span className="text-sm">{Number(rules?.n ?? 0)} on · <Link href="/alerts" className={link}>manage in Regressions</Link></span></Row>
      </Section>
    </>
  );
}
