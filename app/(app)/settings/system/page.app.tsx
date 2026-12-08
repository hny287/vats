import { statfsSync } from 'node:fs';
import { sql } from 'kysely';
import Link from 'next/link';
import { Badge } from '@/components/ui/badge';
import { Row, Section } from '@/components/vats/settings-ui';
import { requirePage } from '@/lib/server/auth';
import { db } from '@/lib/server/db';
import { RECORDINGS, localUsage } from '@/lib/server/storage';
import { displayTz } from '@/lib/server/settings';
import pkg from '@/package.json';

export const metadata = { title: 'System · Settings · VATS' };
export const dynamic = 'force-dynamic';

const size = (b: number) => (b >= 1e9 ? `${(b / 1e9).toFixed(1)} GB` : b >= 1e6 ? `${(b / 1e6).toFixed(0)} MB` : `${Math.round(b / 1e3)} KB`);
const since = (iso: string) => { const s = Math.round((Date.now() - new Date(iso).getTime()) / 1000); return s < 60 ? `${s} s ago` : s < 3600 ? `${Math.round(s / 60)} min ago` : `${Math.round(s / 3600)} h ago`; };
const link = 'text-primary underline-offset-4 hover:underline';

export default async function SystemPage() {
  await requirePage('settings', 'read');
  const [hb, counts, rescores, next, dbSize] = await Promise.all([
    db.selectFrom('settings').select('value').where('key', '=', 'worker_status').executeTakeFirst(),
    db.selectFrom('runs').select(['status', (e) => e.fn.countAll<number>().as('n')]).where('status', 'in', ['queued', 'preparing', 'connecting', 'live', 'collecting', 'scoring']).groupBy('status').execute(),
    db.selectFrom('run_rescores').select((e) => e.fn.countAll<number>().as('n')).where('status', 'in', ['queued', 'running']).executeTakeFirst(),
    db.selectFrom('schedules').select(['name', 'next_run_at']).where('enabled', '=', true).orderBy('next_run_at').limit(1).executeTakeFirst(),
    sql<{ bytes: string }>`select pg_database_size(current_database()) as bytes`.execute(db),
  ]);
  const w = (hb?.value ?? null) as { at: string; startedAt: string; pid: number; active: number; node: string } | null;
  const alive = !!w && Date.now() - new Date(w.at).getTime() < 30_000;
  const n = (st: string[]) => counts.filter((c) => st.includes(c.status)).reduce((a, c) => a + Number(c.n), 0);
  const disk = (() => { try { const f = statfsSync(RECORDINGS); return { free: f.bavail * f.bsize, total: f.blocks * f.bsize }; } catch { return null; } })();
  const rec = localUsage();
  const fmt = (d: Date | string) => new Date(d).toLocaleString('en-US', { timeZone: displayTz(), dateStyle: 'medium', timeStyle: 'short' });
  return (
    <>
      <Section title="Worker" description="Runs the calls, scores them, sends notifications, fires schedules and applies retention. Checked in every 10 seconds.">
        <Row label="Status">
          <span className="flex flex-wrap items-center gap-2 text-sm">{alive ? <Badge>Running</Badge> : <Badge variant="destructive">Not responding</Badge>}
            {w ? <span className="text-muted-foreground">last seen {since(w.at)} · up since {fmt(w.startedAt)} · process {w.pid}</span> : <span className="text-muted-foreground">has never checked in</span>}</span>
        </Row>
        {!alive && <Row label="What to do" hint="Queued runs wait until it is back."><span className="text-sm">On the server: <code className="bg-muted px-1.5 py-0.5 font-mono text-xs">pm2 restart vats-worker</code>, then <code className="bg-muted px-1.5 py-0.5 font-mono text-xs">pm2 logs vats-worker</code> if it stops again.</span></Row>}
        <Row label="Queue"><span className="text-sm">{n(['queued'])} waiting · {n(['preparing', 'connecting', 'live', 'collecting', 'scoring'])} in progress · {Number(rescores?.n ?? 0)} rescores · <Link href="/runs" className={link}>see runs</Link></span></Row>
        <Row label="Next schedule"><span className="text-sm">{next?.next_run_at ? <>“{next.name}” at {fmt(next.next_run_at)} · <Link href="/batches" className={link}>schedules</Link></> : 'None'}</span></Row>
      </Section>
      <Section title="Storage">
        <Row label="Database" hint="Postgres: runs, scores, transcripts, settings."><span className="text-sm tabular-nums">{size(Number(dbSize.rows[0]?.bytes ?? 0))}</span></Row>
        <Row label="Recordings on disk"><span className="text-sm tabular-nums">{size(rec.bytes)} in {rec.runs} run{rec.runs === 1 ? '' : 's'} · <Link href="/settings/data" className={link}>retention</Link></span></Row>
        {disk && <Row label="Free disk space" hint="Where recordings are written. Calls stop recording if it fills up.">
          <div className="grid gap-2">
            <span className="text-sm tabular-nums">{size(disk.free)} free of {size(disk.total)}</span>
            <div className="h-2 bg-muted" role="progressbar" aria-label="Disk used" aria-valuenow={Math.round((1 - disk.free / disk.total) * 100)} aria-valuemin={0} aria-valuemax={100}><div className={disk.free / disk.total < 0.1 ? 'h-full bg-destructive' : 'h-full bg-primary'} style={{ width: `${(1 - disk.free / disk.total) * 100}%` }} /></div>
          </div>
        </Row>}
      </Section>
      <Section title="Versions">
        <Row label="VATS"><span className="font-mono text-sm">{pkg.version}</span></Row>
        <Row label="Node.js" hint="Web app / worker"><span className="font-mono text-sm">{process.version} / {w?.node ?? 'unknown'}</span></Row>
        <Row label="Better Auth"><span className="font-mono text-sm">{pkg.dependencies['better-auth']}</span></Row>
        <Row label="Next.js"><span className="font-mono text-sm">{pkg.dependencies.next}</span></Row>
      </Section>
    </>
  );
}
