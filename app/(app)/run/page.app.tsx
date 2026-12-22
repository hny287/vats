'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { toast } from 'sonner';
import { AlertTriangle, Loader2, Play } from 'lucide-react';
import { cn } from '@/lib/utils';
import { PageHeader } from '@/components/vats/page-header';
import { PlatformBadge, RoleBadge } from '@/components/vats/bits';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { platform } from '@/lib/mock';
import { useData } from '@/components/vats/data-context';
import { Input } from '@/components/ui/input';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import { clampInt, MAX_AT_ONCE, MAX_MINUTES, MAX_REPEAT, PHONE_LINE_PLATFORMS, startPlan } from '@/lib/call-plan';
import { createBatch, createRun } from '@/lib/server/actions';
import { BRIEF_MODES, type BriefMode } from '@/lib/target-brief';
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
  const { agents, connections, suites, sheets, model, limits } = useData();
  const sp = useSearchParams();
  const [busy, setBusy] = useState(false);
  const router = useRouter();
  const testers = agents.filter((a) => a.role === 'tester');
  const targets = agents.filter((a) => a.role === 'target');
  const [tester, setTester] = useState(testers[0]?.id ?? '');
  const [target, setTarget] = useState(targets.find((a) => a.reachable)?.id ?? targets[0]?.id ?? '');
  const [suiteId, setSuite] = useState(sp.get('suite') ?? suites[0]?.id ?? '');
  const [brief, setBrief] = useState<BriefMode>('role');
  const [sheetId, setSheet] = useState(sp.get('sheet') ?? sheets[0]?.id ?? '');

  // Call setup. Numbers are kept as typed and clamped where used; '' = the default shown as placeholder.
  const [split, setSplit] = useState(false);
  const [minutesIn, setMinutes] = useState({ one: '', split: '' });
  const [repeatIn, setRepeat] = useState('1');
  const [atOnceIn, setAtOnce] = useState('');
  const [phone, setPhone] = useState(false);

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

  const mode = split ? 'split' : 'one';
  const defaultMinutes = split ? Math.min(5, limits.maxMinutes) : limits.maxMinutes;
  const minutes = clampInt(minutesIn[mode], 1, MAX_MINUTES, defaultMinutes), repeat = clampInt(repeatIn, 1, MAX_REPEAT, 1);
  const calls = (split ? s.cases.length : 1) * repeat;
  const atOnce = clampInt(atOnceIn, 1, MAX_AT_ONCE, Math.min(MAX_AT_ONCE, Math.max(1, calls)));
  const plan = startPlan(calls, atOnce, limits);
  // Phone line applies to the sides on a platform that supports it; with none, the choice is off.
  const phoneSides = [t, g].filter((a) => PHONE_LINE_PLATFORMS.includes(a.platform));
  const phoneLine = phone && phoneSides.length > 0;
  const plural = (n: number, w: string) => `${n} ${w}${n === 1 ? '' : 's'}`;

  const start = async () => {
    setBusy(true);
    if (split || repeat > 1) {
      const b = await createBatch({ name: `${s.name} · ${split ? 'one call per case' : `${repeat} calls`}`, tester, suite: suiteId, sheet: sheetId, targets: [target], repeat, concurrency: atOnce, brief, perCase: split, maxMinutes: minutes, phoneLine });
      setBusy(false);
      if (!b.ok) { toast.error(b.error); return; }
      toast.success(`${plural(calls, 'call')} queued`);
      router.push(`/batches/${(b.data as { id: string }).id}`);
      return;
    }
    const r = await createRun({ tester, target, suite: suiteId, sheet: sheetId, brief, maxMinutes: minutes, phoneLine });
    setBusy(false);
    if (!r.ok) { toast.error(r.error); return; }
    toast.success('Run queued', { description: 'It starts once the run worker is connected.' });
    router.push(`/runs/${r.data}`);
  };

  return (
    <>
      <PageHeader title="Run test" description="Pick who calls, who answers, what to test and how to score it." />
      <div className="grid gap-6 p-4 md:p-8 xl:grid-cols-[minmax(0,1fr)_360px]">
        <div className="grid content-start gap-6">
          {/* the matchup: tester and target, joined by the room */}
          <Card>
            <CardHeader><CardTitle>Who talks</CardTitle><CardDescription>The tester plays the caller and works through the suite. The target is the agent under test.</CardDescription></CardHeader>
            <CardContent className="grid items-stretch gap-4 md:grid-cols-[minmax(0,1fr)_120px_minmax(0,1fr)]">
              <div className="grid content-start gap-3 rounded-lg border p-4">
                <div className="flex items-center justify-between gap-2"><RoleBadge role="tester" /><PlatformBadge id={t.platform} /></div>
                <Picker label="Tester agent" value={tester} onChange={setTester} items={testers.map((a) => ({ id: a.id, name: a.name, meta: [platform(a.platform).label, a.voice].filter(Boolean).join(' · ') }))} />
                {t.persona && <p className="line-clamp-3 text-xs text-muted-foreground">{t.persona}</p>}
              </div>
              {/* the call between them */}
              <div className="grid place-items-center gap-2 py-2 text-center" aria-hidden>
                <div className="flex h-10 items-center gap-[3px]">
                  {Array.from({ length: 11 }, (_, i) => <span key={i} className={cn('w-1 rounded-full motion-safe:animate-[vats-eq_1.1s_ease-in-out_infinite]', i < 5 ? 'bg-tester' : i > 5 ? 'bg-target' : 'bg-muted-foreground/40')} style={{ height: `${30 + ((i * 37) % 60)}%`, animationDelay: `${i * 90}ms` }} />)}
                </div>
                <span className="text-xs text-muted-foreground">LiveKit room<br />one per call</span>
                <style>{`@keyframes vats-eq{0%,100%{transform:scaleY(.45)}50%{transform:scaleY(1)}}`}</style>
              </div>
              <div className="grid content-start gap-3 rounded-lg border p-4">
                <div className="flex items-center justify-between gap-2"><RoleBadge role="target" /><PlatformBadge id={g.platform} /></div>
                <Picker label="Target agent" value={target} onChange={setTarget} items={targets.map((a) => ({ id: a.id, name: a.name, meta: platform(a.platform).label }))} />
                <p className="text-xs text-muted-foreground">{joins(g.platform)} · version recorded with the run</p>
              </div>
            </CardContent>
            <CardContent className="grid gap-2 border-t pt-4 sm:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)] sm:items-center">
              <div className="grid gap-0.5"><Label htmlFor="brief">Tell the tester about the target</Label><span className="text-xs text-muted-foreground">Added to the tester&apos;s instructions for this run. Shown on the run page.</span></div>
              <div className="grid gap-1">
                <Select value={brief} onValueChange={(v) => setBrief(v as BriefMode)}>
                  <SelectTrigger id="brief" className="w-full"><SelectValue /></SelectTrigger>
                  <SelectContent>{BRIEF_MODES.map(([v, l]) => <SelectItem key={v} value={v}>{l}</SelectItem>)}</SelectContent>
                </Select>
                <span className="text-xs text-muted-foreground">{BRIEF_MODES.find(([v]) => v === brief)?.[2]}</span>
              </div>
            </CardContent>
          </Card>

          {/* what is tested and how it is scored, with a preview of each */}
          <div className="grid gap-6 lg:grid-cols-2">
            <Card>
              <CardHeader><CardTitle>Test suite</CardTitle><CardDescription><Link href="/suites/new" className="text-primary hover:underline">New suite</Link></CardDescription></CardHeader>
              <CardContent className="grid gap-4">
                <Picker label="Suite" value={suiteId} onChange={setSuite} items={suites.map((x) => ({ id: x.id, name: x.name, meta: `${x.cases.length} cases · about ${x.minutes} min` }))} />
                <ol className="grid gap-2 text-sm">
                  {s.cases.slice(0, 6).map((c) => <li key={c.id} className="grid grid-cols-[28px_minmax(0,1fr)] gap-2"><span className="font-mono text-xs leading-5 text-primary">{c.id}</span><span className="leading-5">{c.title}</span></li>)}
                  {s.cases.length > 6 && <li className="pl-9 text-xs text-muted-foreground">and {s.cases.length - 6} more</li>}
                </ol>
              </CardContent>
            </Card>
            <Card>
              <CardHeader><CardTitle>Scoring sheet</CardTitle><CardDescription><Link href="/sheets/new" className="text-primary hover:underline">New sheet</Link></CardDescription></CardHeader>
              <CardContent className="grid gap-4">
                <Picker label="Sheet" value={sheetId} onChange={setSheet} items={sheets.map((x) => ({ id: x.id, name: x.name, meta: `${x.criteria.length} criteria · transcript: ${x.transcript === 'stt' ? 'our STT' : 'platform'}` }))} />
                <ul className="grid gap-2 text-sm">
                  {h.criteria.slice(0, 6).map((c) => (
                    <li key={c.id} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2">
                      <span className="truncate">{c.name}</span>
                      <span className="flex items-center gap-2 text-xs text-muted-foreground"><span className="capitalize">{c.kind}</span><span className="w-9 rounded-full bg-muted px-1.5 text-center tabular-nums">{c.weight}</span></span>
                    </li>
                  ))}
                  {h.criteria.length > 6 && <li className="text-xs text-muted-foreground">and {h.criteria.length - 6} more</li>}
                </ul>
              </CardContent>
            </Card>
          </div>

          <Card>
            <CardHeader><CardTitle>Call setup</CardTitle><CardDescription>How the cases are spread over calls, and the limits for this run.</CardDescription></CardHeader>
            <CardContent className="grid gap-6">
              <RadioGroup value={mode} onValueChange={(v) => setSplit(v === 'split')} aria-label="How cases are spread over calls" className="sm:grid-cols-2">
                {([['one', 'One call for all cases', 'The tester works through the whole suite in a single conversation.'], ['split', 'One call per case', 'Every case gets its own call and room, several at the same time.']] as const).map(([v, title, hint]) => (
                  <label key={v} htmlFor={`mode-${v}`} className={cn('flex cursor-pointer gap-3 border p-4', mode === v && 'border-primary')}>
                    <RadioGroupItem id={`mode-${v}`} value={v} className="mt-0.5" />
                    <span className="grid gap-1"><span className="text-sm font-medium">{title}</span><span className="text-xs text-muted-foreground">{hint}</span></span>
                  </label>
                ))}
              </RadioGroup>
              <div className="grid content-start gap-4 sm:grid-cols-3">
                {(split || repeat > 1) && <div className="grid content-start gap-2"><Label htmlFor="at-once">Calls at once</Label><Input id="at-once" type="number" min={1} max={MAX_AT_ONCE} value={atOnceIn} placeholder={String(atOnce)} onChange={(e) => setAtOnce(e.target.value)} /></div>}
                <div className="grid content-start gap-2"><Label htmlFor="max-min">Max minutes per call</Label><Input id="max-min" type="number" min={1} max={MAX_MINUTES} value={minutesIn[mode]} placeholder={String(defaultMinutes)} onChange={(e) => setMinutes((m) => ({ ...m, [mode]: e.target.value }))} /></div>
                <div className="grid content-start gap-2"><Label htmlFor="repeat">{split ? 'Repeat each case' : 'Repeat the call'}</Label><Input id="repeat" type="number" min={1} max={MAX_REPEAT} value={repeatIn} onChange={(e) => setRepeat(e.target.value)} /></div>
              </div>
              <div className="grid gap-2">
                <Label>Audio</Label>
                <RadioGroup value={phoneLine ? 'phone' : 'normal'} onValueChange={(v) => setPhone(v === 'phone')} aria-label="Audio quality between VATS and the agents" className="sm:grid-cols-2">
                  {([['normal', 'Normal', '16 kHz, as the platforms stream it.', false], ['phone', 'Phone line', '8 kHz telephone audio (G.711), so your agent hears and speaks as on a phone call.', phoneSides.length === 0]] as const).map(([v, title, hint, off]) => (
                    <label key={v} htmlFor={`audio-${v}`} className={cn('flex cursor-pointer gap-3 border p-4', (phoneLine ? 'phone' : 'normal') === v && 'border-primary', off && 'cursor-not-allowed opacity-50')}>
                      <RadioGroupItem id={`audio-${v}`} value={v} disabled={off} className="mt-0.5" />
                      <span className="grid gap-1"><span className="text-sm font-medium">{title}</span><span className="text-xs text-muted-foreground">{hint}</span></span>
                    </label>
                  ))}
                </RadioGroup>
                <p className="text-xs text-muted-foreground">{phoneSides.length === 0 ? `Phone line needs an agent on ${PHONE_LINE_PLATFORMS.map((p) => platform(p as typeof t.platform).label).join(' or ')}.` : phoneSides.length === 2 ? 'Applies to both agents.' : `Applies to ${phoneSides[0].name} (${platform(phoneSides[0].platform).label}); the other agent stays at 16 kHz.`}</p>
              </div>
              <p className="text-sm text-muted-foreground" aria-live="polite">
                {calls > 1 ? <>{plural(calls, 'call')}: up to {plan.now} at a time{plan.waiting > 0 ? `, the other ${plan.waiting} wait for a free slot` : ''}. </> : 'One call. '}
                {plan.heldBy === 'workspace' && <>The workspace allows {limits.concurrency} at once (<Link href="/settings/run-defaults" className="text-primary underline">Run defaults</Link>). </>}
                {plan.heldBy === 'rooms' && <>The room server allows {limits.maxRooms} rooms at once (<Link href="/settings/room-server" className="text-primary underline">Room server</Link>). </>}
                {calls > 1 && t.platform === g.platform && <>Tester and target are both on {platform(g.platform).label}, so each call uses two of its calls: up to {2 * plan.now} at once. </>}
                {calls > 1 && 'Other runs in progress share these slots. If your voice platform is at its limit of calls at once, a call waits and tries again.'}
              </p>
            </CardContent>
          </Card>

          <details className="group rounded-lg border bg-card">
            <summary className="cursor-pointer list-none px-6 py-4 font-medium">Tester briefing <span className="ml-2 text-sm font-normal text-muted-foreground">sent at session start; the platform agent itself isn&apos;t edited</span></summary>
            <pre className="mx-6 mb-6 max-h-72 overflow-auto rounded-lg bg-muted p-4 font-mono text-xs leading-relaxed whitespace-pre-wrap">
{`${split ? `Stay in persona. Each call is about one thing only: one of the cases below.
Call start_case(case_id) before you begin and end_case(case_id) when the case has an outcome.
Then say goodbye and end the session.` : `Stay in persona. Cover every case below in this one call.
Call start_case(case_id) before each case and end_case(case_id) after it.
After the last case, say goodbye and end the session.`}

${s.cases.map((c) => `[${c.id}] ${c.title}\n  intent: ${c.intent}\n  expected outcome: ${c.expected}${c.details ? `\n  details: ${c.details}` : ''}`).join('\n\n')}`}
            </pre>
          </details>
        </div>

        {/* summary and start, pinned */}
        <div className="grid content-start gap-4 xl:sticky xl:top-4">
          <Card>
            <CardHeader><CardTitle>This run</CardTitle><CardDescription>{t.name} → {g.name}</CardDescription></CardHeader>
            <CardContent className="grid gap-4 text-sm">
              <div className="grid grid-cols-3 gap-2 text-center">
                {[[String(s.cases.length), 'cases'], [String(calls), calls === 1 ? 'call' : 'calls'], [String(h.criteria.length), 'criteria']].map(([v, k]) => (
                  <div key={k} className="rounded-lg border p-3"><p className="text-2xl font-medium tabular-nums">{v}</p><p className="text-xs text-muted-foreground">{k}</p></div>
                ))}
              </div>
              <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-2">
                <dt className="text-muted-foreground">Agent time</dt><dd className="text-right">up to {calls * minutes} min</dd>
                {calls > 1 && <><dt className="text-muted-foreground">At once</dt><dd className="text-right">up to {plan.now}</dd></>}
                <dt className="text-muted-foreground">Audio</dt><dd className="text-right">{phoneLine ? 'Phone line, 8 kHz' : 'Normal, 16 kHz'}</dd>
                <dt className="text-muted-foreground">Judge</dt><dd className="truncate text-right">{model(h.judge)?.name ?? 'none configured'}</dd>
                <dt className="text-muted-foreground">Transcript</dt><dd className="truncate text-right">{h.transcript === 'stt' ? `Our STT · ${model(h.stt)?.name}` : 'Platform'}</dd>
                <dt className="text-muted-foreground">Room</dt><dd className="text-right">LiveKit, one per call</dd>
                <dt className="text-muted-foreground">Listening</dt><dd className="text-right">each side on its own track</dd>
              </dl>
              {warnings.length > 0 && (
                <Alert variant="destructive">
                  <AlertTriangle />
                  <AlertTitle>Can&apos;t start yet</AlertTitle>
                  <AlertDescription><ul className="list-disc pl-4">{warnings.map((w) => <li key={w}>{w}</li>)}</ul></AlertDescription>
                </Alert>
              )}
              <Button size="lg" className="h-12 text-base" disabled={busy || warnings.length > 0} onClick={start}>
                {busy ? <><Loader2 className="animate-spin" /> Starting…</> : <><Play className="fill-current" /> {calls > 1 ? `Start ${calls} calls` : 'Start run'}</>}
              </Button>
              <p className="text-center text-xs text-muted-foreground">{split ? 'Results come together on one batch page.' : 'Several runs can go at once. Each gets its own room.'}</p>
            </CardContent>
          </Card>
        </div>
      </div>
    </>
  );
}
