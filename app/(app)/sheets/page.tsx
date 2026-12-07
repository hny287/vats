import { requirePage } from '@/lib/server/auth';
import Link from 'next/link';
import { Plus } from 'lucide-react';
import { PageHeader } from '@/components/vats/page-header';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { listModels, listRuns, listSheets } from '@/lib/server/repo';
import { sheetStats } from '@/lib/insights';

export const dynamic = 'force-dynamic';

export default async function SheetsPage() {
  await requirePage('sheet', 'read');
  const [sheets, models, runs] = await Promise.all([listSheets(), listModels(), listRuns()]);
  const model = (id?: string) => models.find((m) => m.id === id);
  return (
    <>
      <PageHeader title="Scoring sheets" description="Weighted criteria, each with a rubric. Reusable across suites and targets." actions={<Button asChild><Link href="/sheets/new"><Plus /> New sheet</Link></Button>} />
      <div className="grid gap-4 p-4 sm:grid-cols-2 md:p-8 xl:grid-cols-3">
        {sheets.map((h) => (
          <Link key={h.id} href={`/sheets/${h.id}`} className="rounded-xl focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none">
            <Card className="h-full transition-colors hover:bg-muted/40">
              <CardHeader><CardTitle>{h.name}</CardTitle><CardDescription>{h.criteria.length} criteria · updated {h.updated}</CardDescription></CardHeader>
              <CardContent className="grid gap-3">
                <div className="flex flex-wrap gap-1">{[...new Set(h.criteria.map((c) => c.category))].map((c) => <Badge key={c} variant="secondary">{c}</Badge>)}{h.criteria.length === 0 && <span className="text-sm text-muted-foreground">No criteria yet</span>}</div>
                {(() => { const st = sheetStats(h, runs); const worst = st.crit.filter((c) => c.fail !== null).sort((a, b) => (b.fail ?? 0) - (a.fail ?? 0))[0]; return st.runs.length ? (
                  <div className="grid grid-cols-3 gap-2 rounded-md bg-muted/50 p-2 text-center">
                    <div><div className="text-xs text-muted-foreground">Runs</div><div className="font-semibold tabular-nums">{st.runs.length}</div></div>
                    <div><div className="text-xs text-muted-foreground">Avg score</div><div className="font-semibold tabular-nums">{Math.round(st.runs.reduce((a, r) => a + (r.score ?? 0), 0) / st.runs.length)}</div></div>
                    <div><div className="text-xs text-muted-foreground">Fails most</div><div className="truncate text-xs font-semibold">{worst?.name ?? '—'}</div></div>
                  </div>) : <div className="rounded-md bg-muted/50 p-2 text-center text-xs text-muted-foreground">Not used in any run yet</div>; })()}
                <div className="grid gap-1 text-xs text-muted-foreground">
                  <span>Judge: {model(h.judge)?.name}</span>
                  <span>Transcript: {h.transcript === 'stt' ? `our STT · ${model(h.stt)?.name}` : 'from the platform'}</span>
                </div>
              </CardContent>
            </Card>
          </Link>
        ))}
      </div>
    </>
  );
}
