'use client';

import { useData } from '@/components/vats/data-context';
import { useActionState, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { toast } from 'sonner';
import { Copy, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Switch } from '@/components/ui/switch';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { ApiKeyDialog } from '@/components/vats/api-key-dialog';
import { ReadOnlyNote, Row, Section } from '@/components/vats/settings-ui';
import { purgeOld, revokeApiKey, saveSetting } from '@/lib/server/actions';
import { changePassword } from '@/lib/server/auth-actions';

type Vals = Record<string, unknown>;
const num = (f: FormData, k: string) => Number(f.get(k));
// Browsers still list some zones by their old names; show the current ones (both work everywhere).
const RENAMED: Record<string, string> = { 'Asia/Calcutta': 'Asia/Kolkata', 'Asia/Saigon': 'Asia/Ho_Chi_Minh', 'Asia/Katmandu': 'Asia/Kathmandu', 'Asia/Rangoon': 'Asia/Yangon', 'Europe/Kiev': 'Europe/Kyiv', 'America/Godthab': 'America/Nuuk', 'Atlantic/Faeroe': 'Atlantic/Faroe', 'Pacific/Enderbury': 'Pacific/Kanton' };
const ZONES = ['UTC', ...[...new Set(Intl.supportedValuesOf('timeZone').map((z) => RENAMED[z] ?? z))].filter((z) => z !== 'UTC').sort()];
const on = (f: FormData, k: string) => f.get(k) === 'on';

/** A settings form that saves one settings key. `canEdit` false: fields disabled, no Save. */
function SettingsForm({ k, build, canEdit, title, description, children }: { k: 'workspace' | 'run_defaults' | 'retention' | 'security' | 'scoring' | 'cost' | 'rooms'; build: (f: FormData) => Vals; canEdit: boolean; title: string; description?: React.ReactNode; children: React.ReactNode }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  return (
    <form onSubmit={async (e) => {
      e.preventDefault(); setBusy(true);
      const res = await saveSetting(k, build(new FormData(e.currentTarget)));
      setBusy(false);
      if (res.ok) { toast.success('Saved'); router.refresh(); } else toast.error(res.error);
    }}>
      <fieldset disabled={!canEdit} className="contents">
        <Section title={title} description={description} footer={canEdit ? <Button type="submit" disabled={busy}>{busy ? 'Saving…' : 'Save'}</Button> : <ReadOnlyNote need="settings: manage" />}>{children}</Section>
      </fieldset>
    </form>
  );
}

export function GeneralForm({ ws, publicUrl, canEdit }: { ws: Vals; publicUrl: string; canEdit: boolean }) {
  return (
    <SettingsForm k="workspace" canEdit={canEdit} title="Workspace" build={(f) => ({ name: f.get('name'), timezone: f.get('timezone') })}>
      <Row label="Name" htmlFor="wn" hint="Shown in notifications and emails."><Input id="wn" name="name" defaultValue={String(ws.name ?? '')} /></Row>
      <Row label="Time zone" hint="Every date in the app is shown in it, and schedules run at these local times. Changing it re-plans every schedule.">
        <Select name="timezone" defaultValue={String(ws.timezone ?? 'UTC')}><SelectTrigger className="w-full"><SelectValue /></SelectTrigger><SelectContent className="max-h-80">{(ZONES.includes(String(ws.timezone ?? 'UTC')) ? ZONES : [String(ws.timezone), ...ZONES]).map((z) => <SelectItem key={z} value={z}>{z.replace(/_/g, ' ')}</SelectItem>)}</SelectContent></Select>
      </Row>
      <Row label="Public URL" htmlFor="pu" hint="Platforms call this address for the start_case and end_case markers. Set with PUBLIC_URL in the server's .env."><Input id="pu" value={publicUrl} readOnly className="font-mono text-sm" /></Row>
    </SettingsForm>
  );
}

export function RunDefaultsForm({ rd, canEdit }: { rd: Vals; canEdit: boolean }) {
  const n = (id: string, name: string, min: number, max: number, def: number) => <Input id={id} name={name} type="number" min={min} max={max} defaultValue={Number(rd[name] ?? def)} className="max-w-40" />;
  return (
    <SettingsForm k="run_defaults" canEdit={canEdit} title="Run defaults" description="Used unless a run or a scoring sheet sets its own."
      build={(f) => ({ maxMinutes: num(f, 'maxMinutes'), graceSeconds: num(f, 'graceSeconds'), concurrency: num(f, 'concurrency'), silenceSeconds: num(f, 'silenceSeconds'), retrySessionStart: on(f, 'retrySessionStart') })}>
      <Row label="Longest session" htmlFor="md" hint="Minutes. The call is ended and scored at this point. (Who speaks first is set on each tester, by its first line.)">{n('md', 'maxMinutes', 1, 120, 20)}</Row>
      <Row label="Grace after the last case" htmlFor="gp" hint="Seconds to keep listening after the tester finishes.">{n('gp', 'graceSeconds', 0, 120, 10)}</Row>
      <Row label="Runs at the same time" htmlFor="cc" hint="Across the whole workspace. Batches can set a lower limit.">{n('cc', 'concurrency', 1, 32, 4)}</Row>
      <Row label="Silence threshold" htmlFor="sl" hint="Seconds of quiet that count as the end of a turn.">{n('sl', 'silenceSeconds', 1, 30, 3)}</Row>
      <Row label="Retry a failed start" hint="If a platform can't start a session, try once more after 3 seconds before failing the run."><Switch name="retrySessionStart" defaultChecked={rd.retrySessionStart !== false} aria-label="Retry a failed start" /></Row>
    </SettingsForm>
  );
}

export function RetentionForm({ rt, canEdit }: { rt: Vals; canEdit: boolean }) {
  return (
    <SettingsForm k="retention" canEdit={canEdit} title="How long things are kept" description="Checked every hour by the worker. Runs in progress are never touched." build={(f) => ({ recordingsDays: num(f, 'recordingsDays'), dataDays: num(f, 'dataDays') })}>
      <Row label="Recordings" htmlFor="rr" hint="Days. After this the audio is deleted; the run, transcript and scores stay."><Input id="rr" name="recordingsDays" type="number" min={1} max={3650} defaultValue={Number(rt.recordingsDays ?? 30)} className="max-w-40" /></Row>
      <Row label="Runs" htmlFor="rt" hint="Days. After this the whole run is deleted: transcript, scores and recordings."><Input id="rt" name="dataDays" type="number" min={1} max={3650} defaultValue={Number(rt.dataDays ?? 365)} className="max-w-40" /></Row>
    </SettingsForm>
  );
}

type Key = { id: string; name: string; prefix: string; permissions: Record<string, string[]>; created: string; lastUsed: string; expiresAt: string | null; perHour: number | null };

export function ApiKeysPanel({ keys, publicUrl, example }: { keys: Key[]; publicUrl: string; example: Record<string, string> }) {
  const { when } = useData();
  const router = useRouter();
  const [newKey, setNewKey] = useState<string | null>(null);
  const copy = (t: string) => void navigator.clipboard.writeText(t).then(() => toast('Copied'));
  const ci = `curl -X POST ${publicUrl}/api/v1/runs \\\n  -H "Authorization: Bearer $VATS_KEY" \\\n  -H "Content-Type: application/json" \\\n  -d '${JSON.stringify({ ...example, wait: true })}'`;
  return (
    <>
      <Section title="API keys" description="For the public API at /api/v1. Each key can do only what you tick when you create it." footer={<ApiKeyDialog onCreated={setNewKey} />}>
        {newKey && (
          <div className="grid gap-2 bg-muted/50 px-6 py-4 text-sm">
            <span className="font-medium">Copy this key now. It won&apos;t be shown again.</span>
            <div className="flex items-center gap-2"><code className="min-w-0 flex-1 bg-background p-2 font-mono text-xs break-all">{newKey}</code><Button size="sm" variant="outline" onClick={() => copy(newKey)}><Copy /> Copy</Button></div>
          </div>
        )}
        <Table>
          <TableHeader><TableRow><TableHead className="pl-6">Name</TableHead><TableHead>Can</TableHead><TableHead>Last used</TableHead><TableHead /></TableRow></TableHeader>
          <TableBody>
            {keys.length === 0 && <TableRow><TableCell colSpan={4} className="py-10 text-center text-muted-foreground">No API keys yet.</TableCell></TableRow>}
            {keys.map((k) => (
              <TableRow key={k.id}>
                <TableCell className="pl-6 align-top"><span className="grid"><span className="font-medium">{k.name}</span><span className="font-mono text-xs text-muted-foreground">{k.prefix}•••• · {k.created}</span></span></TableCell>
                <TableCell className="max-w-sm align-top text-xs whitespace-normal">
                  {Object.entries(k.permissions).map(([r, a]) => <span key={r} className="block">{r}: {a.join(', ')}</span>)}
                  {(k.expiresAt || k.perHour) && <span className="block text-muted-foreground">{[k.expiresAt && `expires ${when(k.expiresAt)}`, k.perHour && `${k.perHour} per hour`].filter(Boolean).join(' · ')}</span>}
                </TableCell>
                <TableCell className="align-top text-muted-foreground">{k.lastUsed}</TableCell>
                <TableCell className="pr-4 text-right align-top"><Button variant="ghost" size="icon-sm" aria-label={`Revoke ${k.name}`} onClick={async () => { if (!window.confirm(`Revoke ${k.name}? Anything using it stops working.`)) return; const res = await revokeApiKey(k.id); if (res.ok) { toast('Key revoked'); router.refresh(); } else toast.error(res.error); }}><Trash2 /></Button></TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </Section>
      <Section title="Start a run from CI" description='Needs a key with "run: create". With "wait": true the request returns when the run is scored. Names or ids both work.'>
        <div className="relative px-6 py-5">
          <Button size="sm" variant="outline" className="absolute top-7 right-8" onClick={() => copy(ci)}><Copy /> Copy</Button>
          <pre className="overflow-auto bg-muted p-4 font-mono text-xs">{ci}</pre>
          <p className="mt-3 text-sm text-muted-foreground">Also available: runs (list, get, stop, rescore), batches (list, get, start), schedules, agents, suites and sheets. Each endpoint needs its own permission on the key.</p>
        </div>
      </Section>
    </>
  );
}

export function PasswordSection() {
  const [state, action, busy] = useActionState(changePassword, {});
  return (
    <form action={action}>
      <Section title="Password" description="Changing it signs you out on your other devices." footer={<Button type="submit" disabled={busy}>{busy ? 'Saving…' : 'Change password'}</Button>}>
        <Row label="Current password" htmlFor="cur"><Input id="cur" name="current" type="password" autoComplete="current-password" required /></Row>
        <Row label="New password" htmlFor="npw" hint="At least 12 characters."><Input id="npw" name="next" type="password" autoComplete="new-password" minLength={12} required /></Row>
        {(state?.error || state?.ok) && <p role={state.error ? 'alert' : 'status'} className={state.error ? 'px-6 py-3 text-sm text-destructive' : 'px-6 py-3 text-sm text-ok'}>{state.error ?? 'Password changed.'}</p>}
      </Section>
    </form>
  );
}

export function SecurityForm({ sec, canEdit, enrolled, people }: { sec: Vals; canEdit: boolean; enrolled: number; people: number }) {
  return (
    <SettingsForm k="security" canEdit={canEdit} title="Sign-in rules" description="Apply to everyone in the workspace."
      build={(f) => ({ require2fa: on(f, 'require2fa'), sessionDays: num(f, 'sessionDays'), lockoutAttempts: num(f, 'lockoutAttempts'), lockoutMinutes: num(f, 'lockoutMinutes') })}>
      <Row label="Require two-factor" hint={`People without it can only open their account page until they set it up. ${enrolled} of ${people} ${people === 1 ? 'person has' : 'people have'} it on now. Google and Microsoft sign-ins rely on those accounts' own two-factor.`}>
        <Switch name="require2fa" defaultChecked={!!sec.require2fa} aria-label="Require two-factor" />
      </Row>
      <Row label="Session length" htmlFor="sd" hint="Days. After this everyone signs in again, however active they were (1 to 30).">
        <Input id="sd" name="sessionDays" type="number" min={1} max={30} defaultValue={Number(sec.sessionDays)} className="max-w-40" />
      </Row>
      <Row label="Lock out after" hint="Wrong passwords in a row from one address for one email, then how long sign-in is blocked.">
        <div className="flex flex-wrap items-center gap-2 text-sm">
          <Input aria-label="Attempts" name="lockoutAttempts" type="number" min={3} max={50} defaultValue={Number(sec.lockoutAttempts)} className="w-24" /> attempts, for
          <Input aria-label="Minutes" name="lockoutMinutes" type="number" min={1} max={1440} defaultValue={Number(sec.lockoutMinutes)} className="w-24" /> minutes
        </div>
      </Row>
    </SettingsForm>
  );
}

export function ScoringForm({ sc, canEdit }: { sc: Vals; canEdit: boolean }) {
  return (
    <SettingsForm k="scoring" canEdit={canEdit} title="Review and regressions" description="Applies to runs scored from now on."
      build={(f) => ({ reviewBelow: num(f, 'reviewBelow') / 100, baselineDays: num(f, 'baselineDays') })}>
      <Row label="Send to review below" htmlFor="rb" hint="Judge confidence, in %. Verdicts the judge is less sure of go to the review queue on Insights for a person to confirm or override.">
        <div className="flex items-center gap-2 text-sm"><Input id="rb" name="reviewBelow" type="number" min={0} max={100} defaultValue={Math.round(Number(sc.reviewBelow) * 100)} className="w-24" /> %</div>
      </Row>
      <Row label="Regression baseline" htmlFor="bd" hint="Days. A new run is compared with the same target's runs from this window when checking regression rules.">
        <Input id="bd" name="baselineDays" type="number" min={1} max={90} defaultValue={Number(sc.baselineDays)} className="max-w-40" />
      </Row>
    </SettingsForm>
  );
}

type Rate = { name: string; inPerM: string; outPerM: string; perMin: string };
/** Monthly cap plus your own rates: per million tokens for models, per minute for platforms. Saved together. */
export function CostForm({ cap, prices, canEdit }: { cap: number; prices: Record<string, { inPerM?: number; outPerM?: number; perMin?: number }>; canEdit: boolean }) {
  const router = useRouter();
  const [capUsd, setCap] = useState(cap ? String(cap) : ''), [busy, setBusy] = useState(false);
  const [rows, setRows] = useState<Rate[]>(Object.entries(prices).map(([name, p]) => ({ name, inPerM: p.inPerM?.toString() ?? '', outPerM: p.outPerM?.toString() ?? '', perMin: p.perMin?.toString() ?? '' })));
  const set = (i: number, k: keyof Rate, v: string) => setRows((r) => r.map((x, j) => (j === i ? { ...x, [k]: v } : x)));
  const save = async () => {
    setBusy(true);
    const p = Object.fromEntries(rows.filter((r) => r.name.trim()).map((r) => [r.name.trim().toLowerCase(), Object.fromEntries((['inPerM', 'outPerM', 'perMin'] as const).filter((k) => r[k] !== '').map((k) => [k, Number(r[k])]))]));
    const res = await saveSetting('cost', { monthlyCapUsd: Number(capUsd) || 0, prices: p });
    setBusy(false);
    if (res.ok) { toast.success('Saved'); router.refresh(); } else toast.error(res.error);
  };
  return (
    <fieldset disabled={!canEdit} className="contents">
      <Section title="Spending cap" footer={canEdit ? <Button disabled={busy} onClick={save}>{busy ? 'Saving…' : 'Save'}</Button> : <ReadOnlyNote need="settings: manage" />}>
        <Row label="Monthly cap" htmlFor="cap" hint="USD. Once this month's runs have cost this much, new runs, batches and scheduled runs are refused until next month. Empty or 0: no cap.">
          <div className="flex items-center gap-2 text-sm">$<Input id="cap" type="number" min={0} step="1" value={capUsd} onChange={(e) => setCap(e.target.value)} placeholder="No cap" className="max-w-40" /></div>
        </Row>
      </Section>
      <Section title="Your rates" description="Use these when your prices differ from list prices. A name matches any model or platform that contains it: “gpt-4.1” covers “gpt-4.1-2025-04-14”, “vapi” covers Vapi calls. A platform rate replaces what the platform reports."
        footer={canEdit ? <><Button disabled={busy} onClick={save}>{busy ? 'Saving…' : 'Save'}</Button><Button variant="outline" onClick={() => setRows((r) => [...r, { name: '', inPerM: '', outPerM: '', perMin: '' }])}>Add a rate</Button></> : undefined}>
        <Table>
          <TableHeader><TableRow><TableHead className="pl-6">Model or platform</TableHead><TableHead>Input $/M tokens</TableHead><TableHead>Output $/M tokens</TableHead><TableHead>$/minute</TableHead><TableHead /></TableRow></TableHeader>
          <TableBody>
            {rows.length === 0 && <TableRow><TableCell colSpan={5} className="py-8 text-center text-muted-foreground">No rates of your own. List prices are used.</TableCell></TableRow>}
            {rows.map((r, i) => (
              <TableRow key={i}>
                <TableCell className="pl-6"><Input aria-label="Model or platform" value={r.name} onChange={(e) => set(i, 'name', e.target.value)} placeholder="gpt-4.1 or vapi" /></TableCell>
                {(['inPerM', 'outPerM', 'perMin'] as const).map((k) => <TableCell key={k}><Input aria-label={k} type="number" min={0} step="0.01" value={r[k]} onChange={(e) => set(i, k, e.target.value)} className="w-28" /></TableCell>)}
                <TableCell className="pr-4 text-right"><Button size="icon-sm" variant="ghost" aria-label="Remove rate" onClick={() => setRows((x) => x.filter((_, j) => j !== i))}><Trash2 /></Button></TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </Section>
    </fieldset>
  );
}

export function RoomsForm({ maxRooms, open, canEdit }: { maxRooms: number; open: number | null; canEdit: boolean }) {
  return (
    <SettingsForm k="rooms" canEdit={canEdit} title="Capacity" description="Each run holds one LiveKit room for its call. When this many are open, new runs wait in the queue until one frees up."
      build={(f) => ({ maxRooms: num(f, 'maxRooms') })}>
      <Row label="Rooms at the same time" htmlFor="mr" hint="Counts every room open on the LiveKit server, including any left behind, so the server is never overloaded. About 10 per CPU core is a safe start.">
        <Input id="mr" name="maxRooms" type="number" min={1} max={500} defaultValue={maxRooms} className="max-w-40" />
      </Row>
      <Row label="Open now"><span className="text-sm tabular-nums">{open === null ? 'LiveKit not reachable' : `${open} of ${maxRooms}`}</span></Row>
    </SettingsForm>
  );
}

export function ExportSection() {
  const [days, setDays] = useState('0');
  const href = (f: string) => `/api/export/runs?format=${f}${days !== '0' ? `&days=${days}` : ''}`;
  return (
    <Section title="Export runs" description="Every run with its tester, target, suite, sheet, status, score, cost and each criterion's run-level score.">
      <Row label="Runs from">
        <Select value={days} onValueChange={setDays}><SelectTrigger className="w-full max-w-60"><SelectValue /></SelectTrigger>
          <SelectContent><SelectItem value="7">The last 7 days</SelectItem><SelectItem value="30">The last 30 days</SelectItem><SelectItem value="90">The last 90 days</SelectItem><SelectItem value="0">All time</SelectItem></SelectContent></Select>
      </Row>
      <Row label="Download" hint="CSV opens in a spreadsheet; JSON keeps the scores per run as an object.">
        <div className="flex gap-2"><Button asChild variant="outline"><a href={href('csv')} download>CSV</a></Button><Button asChild variant="outline"><a href={href('json')} download>JSON</a></Button></div>
      </Row>
    </Section>
  );
}

export function PurgeSection() {
  const router = useRouter();
  const [what, setWhat] = useState<'recordings' | 'runs'>('recordings'), [days, setDays] = useState('30'), [busy, setBusy] = useState(false);
  return (
    <Section title="Delete old data now" description="Runs on its own every hour with the ages above; use this to clean up at once. Runs in progress are never touched. This can't be undone.">
      <Row label="Delete" hint={what === 'runs' ? 'The whole run: transcript, scores, cost and recordings.' : 'Only the audio. Runs, transcripts and scores stay.'}>
        <div className="flex flex-wrap items-center gap-2 text-sm">
          <Select value={what} onValueChange={(v) => setWhat(v as typeof what)}><SelectTrigger className="w-40"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="recordings">Recordings</SelectItem><SelectItem value="runs">Whole runs</SelectItem></SelectContent></Select>
          older than <Input aria-label="Days" type="number" min={1} max={3650} value={days} onChange={(e) => setDays(e.target.value)} className="w-24" /> days
          <Button variant="destructive" disabled={busy || !(Number(days) >= 1)} onClick={async () => {
            if (!window.confirm(`Delete ${what === 'runs' ? 'every finished run' : 'the recordings of every finished run'} older than ${days} days? This can't be undone.`)) return;
            setBusy(true); const r = await purgeOld({ what, days: Number(days) }); setBusy(false);
            if (!r.ok) toast.error(r.error); else { toast.success(String(r.data)); router.refresh(); }
          }}>{busy ? 'Deleting…' : 'Delete now'}</Button>
        </div>
      </Row>
    </Section>
  );
}

export const ComponentsLink = ({ hash, children }: { hash: string; children: React.ReactNode }) => <Link href={`/components#${hash}`} className="text-primary underline-offset-4 hover:underline">{children}</Link>;
