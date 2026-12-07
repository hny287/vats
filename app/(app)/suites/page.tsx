import { requirePage } from '@/lib/server/auth';
import Link from 'next/link';
import { Plus } from 'lucide-react';
import { PageHeader } from '@/components/vats/page-header';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { listRuns, listSuites } from '@/lib/server/repo';
import { Bar, ScoreNumber } from '@/components/vats/bits';
import { Badge } from '@/components/ui/badge';
import { suiteStats } from '@/lib/insights';

export const dynamic = 'force-dynamic';

export default async function SuitesPage() {
  await requirePage('suite', 'read');
  const [suites, runs] = await Promise.all([listSuites(), listRuns()]);
  return (
    <>
      <PageHeader title="Test suites" description="Ordered cases the tester works through in one session. Each case has an intent and an expected outcome." actions={<Button asChild><Link href="/suites/new"><Plus /> New suite</Link></Button>} />
      <div className="grid gap-4 p-4 sm:grid-cols-2 md:p-8 xl:grid-cols-3">
        {suites.length === 0 && <p className="text-muted-foreground">No suites yet. Create one to start testing.</p>}
        {suites.map((s) => { const st = suiteStats(s, runs); const hard = st.cases.slice().sort((a, b) => a.avg - b.avg)[0]; return (
          <Link key={s.id} href={`/suites/${s.id}`} className="rounded-xl focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none">
            <Card className="h-full transition-colors hover:bg-muted/40">
              <CardHeader><CardTitle>{s.name}</CardTitle><CardDescription>{s.description}</CardDescription></CardHeader>
              <CardContent className="grid gap-3">
                <ol className="grid gap-1 text-sm text-muted-foreground">
                  {s.cases.slice(0, 3).map((c) => <li key={c.id} className="truncate"><span className="font-mono text-xs">{c.id}</span> {c.title}</li>)}
                  {s.cases.length > 3 && <li className="text-xs">+ {s.cases.length - 3} more</li>}
                </ol>
                <div className="flex flex-wrap gap-1">{[...new Set(st.cases.map((c) => c.category))].map((c) => <Badge key={c} variant="secondary">{c}</Badge>)}</div>
                <div className="grid grid-cols-3 gap-2 rounded-md bg-muted/50 p-2 text-center">
                  <div><div className="text-xs text-muted-foreground">Runs</div><div className="font-semibold tabular-nums">{st.runs}</div></div>
                  <div><div className="text-xs text-muted-foreground">Pass rate</div><div className="font-semibold tabular-nums">{st.runs ? `${st.pass}%` : '—'}</div></div>
                  <div><div className="text-xs text-muted-foreground">Avg</div><ScoreNumber value={st.runs ? st.avg : undefined} /></div>
                </div>
                {st.runs > 0 && hard && <div className="grid gap-1"><span className="text-xs text-muted-foreground">Hardest: {hard.title}</span><Bar value={hard.avg} /></div>}
                <div className="flex justify-between text-xs text-muted-foreground"><span>{s.cases.length} cases · about {s.minutes} min</span><span>updated {s.updated}</span></div>
              </CardContent>
            </Card>
          </Link>
        ); })}
      </div>
    </>
  );
}
