'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { toast } from 'sonner';
import { AlertTriangle, ArrowRight, Play } from 'lucide-react';
import { PageHeader } from '@/components/vats/page-header';
import { PlatformBadge, RoleBadge } from '@/components/vats/bits';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { platform } from '@/lib/mock';
import { useData } from '@/components/vats/data-context';
import { createRun } from '@/lib/server/actions';
import { useSearchParams } from 'next/navigation';
import { Suspense } from 'react';

function Picker({ label, value, onChange, items }: { label: string; value: string; onChange: (v: string) => void; items: { id: string; name: string; meta: string }[] }) {
  return (
    <div className="grid gap-2">
      <Label>{label}</Label>
      <Select value={value} onValueChange={onChange}>
        {/* Closed: the name only. Open: name plus details. The selected one's details sit under the field. */}
        <SelectTrigger className="w-full"><SelectValue placeholder="Pick one">{items.find((i) => i.id === value)?.name}</SelectValue></SelectTrigger>
        <SelectContent>
          {items.map((i) => (
            <SelectItem key={i.id} value={i.id}>
              <span className="flex flex-col">
                <span>{i.name}</span>
                <span className="text-xs text-muted-foreground">{i.meta}</span>
              </span>
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      {items.find((i) => i.id === value)?.meta && <p className="text-xs text-muted-foreground">{items.find((i) => i.id === value)!.meta}</p>}
    </div>
  );
}

export default function RunTestPage() {
  return <Suspense><RunTest /></Suspense>;
}

function RunTest() {
  const { agents, connections, suites, sheets, model } = useData();
  const sp = useSearchParams();
  const [busy, setBusy] = useState(false);
  const router = useRouter();
  const testers = agents.filter((a) => a.role === 'tester');
  const targets = agents.filter((a) => a.role === 'target');
  const [tester, setTester] = useState(testers[0]?.id ?? '');
  const [target, setTarget] = useState(targets.find((a) => a.reachable)?.id ?? targets[0]?.id ?? '');
  const [suiteId, setSuite] = useState(sp.get('suite') ?? suites[0]?.id ?? '');
  const [sheetId, setSheet] = useState(sp.get('sheet') ?? sheets[0]?.id ?? '');

  const t = testers.find((a) => a.id === tester);
  const g = targets.find((a) => a.id === target);
  const s = suites.find((x) => x.id === suiteId);
  const h = sheets.find((x) => x.id === sheetId);
  if (!t || !g || !s || !h) {
    const missing = [!t && ['a tester agent', '/agents/new'], !g && ['a target agent', '/agents'], !s && ['a test suite', '/suites/new'], !h && ['a scoring sheet', '/sheets/new']].filter(Boolean) as [string, string][];
    return (
      <>
        <PageHeader title="Run test" description="Pick who calls, who answers, what to test and how to score it." />
        <div className="p-4 md:p-8"><Card className="max-w-xl"><CardHeader><CardTitle>Almost there</CardTitle><CardDescription>A run needs a tester, a target, a suite and a sheet. Still missing:</CardDescription></CardHeader>
          <CardContent><ul className="grid gap-2">{missing.map(([what, href]) => <li key={href}><Link href={href} className="text-primary underline">Add {what}</Link></li>)}</ul></CardContent></Card></div>
      </>
    );
  }
  const conn = connections.find((c) => c.id === g.connection);
  const warnings = [
    !g.reachable && `${g.name} hasn't been fetched from ${platform(g.platform).label} yet, so we can't start a session with it.`,
    conn?.status === 'error' && `The ${conn.name} connection is failing: ${conn.error}`,
    h.criteria.length === 0 && `${h.name} has no criteria yet.`,
    s.cases.length === 0 && `${s.name} has no cases yet.`,
  ].filter(Boolean) as string[];
  const joins = (p: typeof t.platform) => (p === 'livekit' ? 'joins the room directly' : 'bridged into the room');

  return (
    <>
      <PageHeader title="Run test" description="Pick who calls, who answers, what to test and how to score it. Each agent gets a session through its platform's REST API, and both are put in a fresh LiveKit room." />
      <div className="grid gap-6 p-4 md:p-8 xl:grid-cols-[minmax(0,1fr)_380px]">
        <div className="grid content-start gap-6">
          <Card>
            <CardHeader><CardTitle>Who talks</CardTitle><CardDescription>The tester works through the suite. The target is the agent under test.</CardDescription></CardHeader>
            <CardContent className="grid items-end gap-4 md:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)]">
              <Picker label="Tester agent" value={tester} onChange={setTester} items={testers.map((a) => ({ id: a.id, name: a.name, meta: [platform(a.platform).label, a.voice].filter(Boolean).join(' · ') }))} />
              <ArrowRight className="mx-auto mb-3 hidden size-5 text-muted-foreground md:block" />
              <Picker label="Target agent" value={target} onChange={setTarget} items={targets.map((a) => ({ id: a.id, name: a.name, meta: platform(a.platform).label }))} />
            </CardContent>
          </Card>
          <Card>
            <CardHeader><CardTitle>What to test and how to score it</CardTitle><CardDescription>Need a new one? <Link href="/suites/new" className="text-primary underline">New suite</Link> · <Link href="/sheets/new" className="text-primary underline">New sheet</Link></CardDescription></CardHeader>
            <CardContent className="grid gap-4 md:grid-cols-2">
              <Picker label="Test suite" value={suiteId} onChange={setSuite} items={suites.map((x) => ({ id: x.id, name: x.name, meta: `${x.cases.length} cases · about ${x.minutes} min` }))} />
              <Picker label="Scoring sheet" value={sheetId} onChange={setSheet} items={sheets.map((x) => ({ id: x.id, name: x.name, meta: `${x.criteria.length} criteria · transcript: ${x.transcript === 'stt' ? 'our STT' : 'platform'}` }))} />
            </CardContent>
          </Card>
          <Card>
            <CardHeader><CardTitle>Tester briefing</CardTitle><CardDescription>Sent with the tester's session start as per-session variables. The platform agent itself is not edited.</CardDescription></CardHeader>
            <CardContent>
              <pre className="max-h-72 overflow-auto rounded-md bg-muted p-4 font-mono text-xs leading-relaxed whitespace-pre-wrap">
{`Stay in persona. Work through these cases in order.
Call start_case(case_id) before each case and end_case(case_id) after it.
After the last case, say goodbye and end the session.

${s.cases.map((c) => `[${c.id}] ${c.title}\n  intent: ${c.intent}\n  expected outcome: ${c.expected}${c.details ? `\n  details: ${c.details}` : ''}`).join('\n\n')}`}
              </pre>
            </CardContent>
          </Card>
        </div>

        <div className="grid content-start gap-4 xl:sticky xl:top-4">
          <Card>
            <CardHeader><CardTitle>This run</CardTitle></CardHeader>
            <CardContent className="grid gap-4 text-sm">
              <div className="grid gap-2 rounded-md border p-3">
                <div className="flex items-center justify-between gap-2"><RoleBadge role="tester" /><PlatformBadge id={t.platform} /></div>
                <div className="font-medium">{t.name}</div>
                <div className="text-xs text-muted-foreground">REST session start · {joins(t.platform)}</div>
              </div>
              <div className="grid gap-2 rounded-md border p-3">
                <div className="flex items-center justify-between gap-2"><RoleBadge role="target" /><PlatformBadge id={g.platform} /></div>
                <div className="font-medium">{g.name}</div>
                <div className="text-xs text-muted-foreground">REST session start · {joins(g.platform)}</div>
              </div>
              <dl className="grid grid-cols-2 gap-x-4 gap-y-2">
                <dt className="text-muted-foreground">Cases</dt><dd className="text-right tabular-nums">{s.cases.length}</dd>
                <dt className="text-muted-foreground">Estimated length</dt><dd className="text-right tabular-nums">about {s.minutes} min</dd>
                <dt className="text-muted-foreground">Sessions</dt><dd className="text-right">1 (fits)</dd>
                <dt className="text-muted-foreground">Judge</dt><dd className="truncate text-right">{model(h.judge)?.name}</dd>
                <dt className="text-muted-foreground">Transcript</dt><dd className="text-right">{h.transcript === 'stt' ? `Our STT · ${model(h.stt)?.name}` : 'Platform'}</dd>
              </dl>
              <div className="grid gap-1.5 rounded-md border p-3">
                <div className="flex items-center justify-between"><span className="font-medium">Scoring pipeline</span><Link href="/components" className="text-xs text-primary hover:underline">Swap parts</Link></div>
                {[['Room', 'LiveKit server (local container)'], ['Listening', 'each side on its own track'], ['VAD', 'Silero VAD'], ['Transcript', h.transcript === 'stt' ? `Our STT · ${model(h.stt)?.name}` : 'Platform transcript'], ['Judge', `${model(h.judge)?.name} via Mastra`], ['Recordings', 'Local disk']].map(([k, v]) => (
                  <div key={k} className="flex justify-between gap-3 text-xs"><span className="text-muted-foreground">{k}</span><span className="text-right">{v}</span></div>
                ))}
              </div>
              {warnings.length > 0 && (
                <Alert variant="destructive">
                  <AlertTriangle />
                  <AlertTitle>Can't start yet</AlertTitle>
                  <AlertDescription><ul className="list-disc pl-4">{warnings.map((w) => <li key={w}>{w}</li>)}</ul></AlertDescription>
                </Alert>
              )}
              <Button size="lg" disabled={busy || warnings.length > 0} onClick={async () => {
                setBusy(true);
                const r = await createRun({ tester, target, suite: suiteId, sheet: sheetId });
                setBusy(false);
                if (!r.ok) { toast.error(r.error); return; }
                toast.success('Run queued', { description: 'It starts once the run worker is connected.' });
                router.push(`/runs/${r.data}`);
              }}>
                <Play /> Run test
              </Button>
              <p className="text-xs text-muted-foreground">Several runs can go at once. Each gets its own room.</p>
            </CardContent>
          </Card>
          <div className="flex flex-wrap gap-2 text-xs text-muted-foreground">
            <Badge variant="outline">No telephony</Badge><Badge variant="outline">Timing measured in our room</Badge>
          </div>
        </div>
      </div>
    </>
  );
}
