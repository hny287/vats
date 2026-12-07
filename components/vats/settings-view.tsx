'use client';

import Link from 'next/link';
import { toast } from 'sonner';
import { Copy, KeyRound, Plus, Trash2 } from 'lucide-react';
import { PageHeader } from '@/components/vats/page-header';
import { ConnStatus } from '@/components/vats/bits';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Switch } from '@/components/ui/switch';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { useActionState, useState } from 'react';
import { useRouter } from 'next/navigation';
import { createApiKey, revokeApiKey, saveSetting } from '@/lib/server/actions';
import { NotificationsSettings, type NotifyView } from '@/components/vats/notifications-settings';
import { ApiKeyDialog } from '@/components/vats/api-key-dialog';
import { TeamSettings, type TeamRole, type TeamUser } from '@/components/vats/team-settings';
import { TwoFactorCard } from '@/components/vats/two-factor-card';
import { StorageSettings, type StorageView } from '@/components/vats/storage-settings';
import { useData } from '@/components/vats/data-context';
import { changePassword, logoutEverywhere } from '@/lib/server/auth-actions';

type Vals = Record<string, Record<string, unknown>>;
type Key = { id: string; name: string; prefix: string; permissions: Record<string, string[]>; created: string; lastUsed: string; expiresAt: string | null; perHour: number | null };
type Hook = { id: string; url: string; events: string[]; status: string; last: string };
const num = (f: FormData, k: string) => Number(f.get(k));
const on = (f: FormData, k: string) => f.get(k) === 'on';

export function SettingsView({ values, keys, hooks, user, livekit, publicUrl, notify, storage, usage, storageActive, team, roles, me, isAdmin }: { values: Vals; keys: Key[]; hooks: Hook[]; user: { name: string; email: string; twoFactor: boolean }; livekit: { url: string; key: string }; publicUrl: string; notify: NotifyView; storage: StorageView; usage: { bytes: number; runs: number }; storageActive: string; team: TeamUser[]; roles: TeamRole[]; me: string; isAdmin: boolean }) {
  const { agents, suites, sheets } = useData();
  const ex = { tester: agents.find((a) => a.role === 'tester')?.name ?? 'My tester', target: agents.find((a) => a.role === 'target')?.name ?? 'My target', suite: suites[0]?.name ?? 'My suite', sheet: sheets[0]?.name ?? 'My sheet' };
  const ci = `curl -X POST ${publicUrl}/api/v1/runs \\\n  -H "Authorization: Bearer $VATS_KEY" \\\n  -H "Content-Type: application/json" \\\n  -d '${JSON.stringify({ ...ex, wait: true })}'`;
  const router = useRouter();
  const ws = values.workspace ?? {}, rd = values.run_defaults ?? {}, rt = values.retention ?? {};
  const [newKey, setNewKey] = useState<string | null>(null);
  const [pwState, pwAction, pwBusy] = useActionState(changePassword, {});
  const submit = (key: 'workspace' | 'run_defaults' | 'retention', build: (f: FormData) => Record<string, unknown>) => async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const res = await saveSetting(key, build(new FormData(e.currentTarget)));
    if (res.ok) { toast.success('Settings saved'); router.refresh(); } else toast.error(res.error);
  };
  return (
    <>
      <PageHeader title="Settings" description="Workspace, access, notifications, the LiveKit server and how long data is kept." />
      <div className="p-4 md:p-8">
        <Tabs defaultValue="workspace">
          <TabsList className="h-auto max-w-full flex-wrap justify-start"><TabsTrigger value="workspace">Workspace</TabsTrigger><TabsTrigger value="defaults">Run defaults</TabsTrigger><TabsTrigger value="keys">API keys</TabsTrigger><TabsTrigger value="webhooks">Notifications</TabsTrigger><TabsTrigger value="livekit">Room server</TabsTrigger><TabsTrigger value="data">Recordings and data</TabsTrigger><TabsTrigger value="team">Team</TabsTrigger><TabsTrigger value="security">Account and security</TabsTrigger></TabsList>

          <TabsContent value="workspace" className="mt-4 max-w-2xl">
            <form onSubmit={submit('workspace', (f) => ({ name: f.get('name'), publicUrl: f.get('publicUrl'), timezone: f.get('timezone') }))}><Card>
              <CardHeader><CardTitle>Workspace</CardTitle></CardHeader>
              <CardContent className="grid gap-4">
                <div className="grid gap-2"><Label htmlFor="wn">Name</Label><Input id="wn" name="name" defaultValue={String(ws.name ?? '')} /></div>
                <div className="grid gap-2"><Label htmlFor="pu">Public URL</Label><Input id="pu" value={publicUrl} readOnly /><p className="text-xs text-muted-foreground">Platforms call this address for the start_case and end_case webhooks. Set by PUBLIC_URL in .env on the server.</p></div>
                <div className="grid gap-2"><Label>Time zone</Label><Select name="timezone" defaultValue={String(ws.timezone ?? 'UTC')}><SelectTrigger className="w-full"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="UTC">UTC</SelectItem><SelectItem value="Asia/Kolkata">Asia/Kolkata</SelectItem><SelectItem value="America/Los_Angeles">America/Los_Angeles</SelectItem><SelectItem value="Europe/London">Europe/London</SelectItem></SelectContent></Select></div>
              </CardContent>
              <CardFooter><Button type="submit">Save</Button></CardFooter>
            </Card></form>
          </TabsContent>

          <TabsContent value="defaults" className="mt-4 max-w-2xl">
            <form onSubmit={submit('run_defaults', (f) => ({ maxMinutes: num(f, 'maxMinutes'), graceSeconds: num(f, 'graceSeconds'), concurrency: num(f, 'concurrency'), silenceSeconds: num(f, 'silenceSeconds'), firstSpeaker: f.get('firstSpeaker'), splitLongSuites: on(f, 'splitLongSuites'), retrySessionStart: on(f, 'retrySessionStart') }))}><Card>
              <CardHeader><CardTitle>Run defaults</CardTitle><CardDescription>Used unless a run or sheet overrides them.</CardDescription></CardHeader>
              <CardContent className="grid gap-4 sm:grid-cols-2">
                <div className="grid gap-2"><Label htmlFor="md">Max session length (min)</Label><Input id="md" name="maxMinutes" type="number" min={1} max={120} defaultValue={Number(rd.maxMinutes ?? 20)} /></div>
                <div className="grid gap-2"><Label htmlFor="gp">Grace after last case (s)</Label><Input id="gp" name="graceSeconds" type="number" min={0} max={120} defaultValue={Number(rd.graceSeconds ?? 10)} /></div>
                <div className="grid gap-2"><Label htmlFor="cc">Concurrent runs limit</Label><Input id="cc" name="concurrency" type="number" min={1} max={32} defaultValue={Number(rd.concurrency ?? 8)} /></div>
                <div className="grid gap-2"><Label htmlFor="sl">Silence threshold (s)</Label><Input id="sl" name="silenceSeconds" type="number" min={1} max={30} defaultValue={Number(rd.silenceSeconds ?? 3)} /></div>
                <div className="grid gap-2"><Label>Who speaks first</Label><Select name="firstSpeaker" defaultValue={String(rd.firstSpeaker ?? 'target')}><SelectTrigger className="w-full"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="target">Target greets first</SelectItem><SelectItem value="tester">Tester speaks first</SelectItem></SelectContent></Select></div>
                <label className="flex items-center justify-between gap-3 rounded-md border p-3 sm:col-span-2"><span className="text-sm">Split long suites across sessions automatically</span><Switch name="splitLongSuites" defaultChecked={rd.splitLongSuites !== false} /></label>
                <label className="flex items-center justify-between gap-3 rounded-md border p-3 sm:col-span-2"><span className="text-sm">Retry a failed session start once</span><Switch name="retrySessionStart" defaultChecked={rd.retrySessionStart !== false} /></label>
              </CardContent>
              <CardFooter><Button type="submit">Save</Button></CardFooter>
            </Card></form>
          </TabsContent>

          <TabsContent value="keys" className="mt-4 grid max-w-4xl gap-4">
            <Card className="py-0">
              <Table>
                <TableHeader><TableRow><TableHead>Name</TableHead><TableHead>Key</TableHead><TableHead>Can</TableHead><TableHead>Created</TableHead><TableHead>Last used</TableHead><TableHead /></TableRow></TableHeader>
                <TableBody>{keys.length === 0 && <TableRow><TableCell colSpan={6} className="py-8 text-center text-muted-foreground">No API keys yet.</TableCell></TableRow>}{keys.map((k) => <TableRow key={k.id}><TableCell className="font-medium">{k.name}</TableCell><TableCell className="font-mono text-xs">{k.prefix}••••</TableCell><TableCell className="max-w-xs text-xs">{Object.entries(k.permissions).map(([r, a]) => `${r}: ${a.join(', ')}`).join(' · ') || 'nothing'}{k.expiresAt && <span className="block text-muted-foreground">expires {new Date(k.expiresAt).toLocaleDateString()}</span>}{k.perHour && <span className="block text-muted-foreground">{k.perHour}/hour</span>}</TableCell><TableCell>{k.created}</TableCell><TableCell className="text-muted-foreground">{k.lastUsed}</TableCell><TableCell className="text-right"><Button variant="ghost" size="icon" aria-label={`Revoke ${k.name}`} onClick={async () => { if (!window.confirm(`Revoke ${k.name}? Anything using it stops working.`)) return; const res = await revokeApiKey(k.id); if (res.ok) { toast('Key revoked'); router.refresh(); } else toast.error(res.error); }}><Trash2 /></Button></TableCell></TableRow>)}</TableBody>
              </Table>
            </Card>
            {newKey && <Card className="border-foreground"><CardContent className="grid gap-2 text-sm"><span className="font-medium">Copy this key now. It won&apos;t be shown again.</span><code className="rounded bg-muted p-2 font-mono text-xs break-all">{newKey}</code><Button size="sm" variant="outline" className="justify-self-start" onClick={() => { void navigator.clipboard.writeText(newKey).then(() => toast('Copied')); }}><Copy /> Copy</Button></CardContent></Card>}
            <ApiKeyDialog onCreated={setNewKey} />
            <Card>
              <CardHeader><CardTitle>Start a run from CI</CardTitle><CardDescription>POST to the public API with a key that has run: create. Names or ids both work. With &quot;wait&quot;: true the request returns when the run finishes, with its score.</CardDescription></CardHeader>
              <CardContent className="relative">
                <Button size="sm" variant="outline" className="absolute top-2 right-8" onClick={() => void navigator.clipboard.writeText(ci).then(() => toast('Copied'))}><Copy /> Copy</Button>
                <pre className="overflow-auto bg-muted p-4 font-mono text-xs">{ci}</pre>
                <p className="mt-3 text-xs text-muted-foreground">Also: <span className="font-mono">GET {publicUrl}/api/v1/runs</span> (latest runs) and <span className="font-mono">GET {publicUrl}/api/v1/runs/&lt;id&gt;</span> (one run, with criteria and per-case scores). Also batches, schedules, agents, suites and sheets; each endpoint needs its own permission on the key.</p>
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="webhooks" className="mt-4 grid max-w-4xl gap-4">
            <NotificationsSettings hooks={hooks} notify={notify} />
          </TabsContent>

          <TabsContent value="livekit" className="mt-4 max-w-2xl">
            <Card>
              <CardHeader><CardTitle>Room server</CardTitle><CardDescription>Room adapter: LiveKit, self-hosted in its own Docker container. Swap it in <Link href="/components#room" className="underline">Components</Link>.</CardDescription></CardHeader>
              <CardContent className="grid gap-4">
                <div className="flex items-center justify-between rounded-md border p-3"><span className="font-mono text-sm">vats-livekit · livekit/livekit-server:v1.9</span><Link href="/rooms" className="text-sm text-primary underline">Status and rooms</Link></div>
                <div className="grid gap-2"><Label htmlFor="lu">Server URL</Label><Input id="lu" defaultValue={livekit.url} readOnly /></div>
                <div className="grid gap-4 sm:grid-cols-2">
                  <div className="grid gap-2"><Label htmlFor="lk">API key</Label><Input id="lk" defaultValue={livekit.key} readOnly /></div>
                  <div className="grid gap-2"><Label htmlFor="ls">API secret</Label><Input id="ls" type="password" defaultValue="" placeholder="stored in .env, never shown" readOnly /></div>
                </div>
                <div className="grid gap-2"><Label htmlFor="lp">UDP port range</Label><Input id="lp" defaultValue="50000-50100" readOnly /></div>
              </CardContent>
              <CardFooter><p className="text-xs text-muted-foreground">Read-only for now. These values come from the LiveKit container, which is set up in the LiveKit step.</p></CardFooter>
            </Card>
          </TabsContent>

          <TabsContent value="data" className="mt-4 grid max-w-2xl gap-4">
            <form onSubmit={submit('retention', (f) => ({ recordingsDays: num(f, 'recordingsDays'), dataDays: num(f, 'dataDays') }))}><Card>
              <CardHeader><CardTitle>How long things are kept</CardTitle><CardDescription>Checked every hour by the worker. Runs still in progress are never touched.</CardDescription></CardHeader>
              <CardContent className="grid gap-4 sm:grid-cols-2">
                <div className="grid gap-2"><Label htmlFor="rr">Keep recordings (days)</Label><Input id="rr" name="recordingsDays" type="number" min={1} max={3650} defaultValue={Number(rt.recordingsDays ?? 30)} /><p className="text-xs text-muted-foreground">After this the audio is deleted; the run, transcript and scores stay.</p></div>
                <div className="grid gap-2"><Label htmlFor="rt">Keep runs (days)</Label><Input id="rt" name="dataDays" type="number" min={1} max={3650} defaultValue={Number(rt.dataDays ?? 365)} /><p className="text-xs text-muted-foreground">After this the whole run is deleted: transcript, scores and recordings.</p></div>
              </CardContent>
              <CardFooter><Button type="submit">Save</Button></CardFooter>
            </Card></form>
            <StorageSettings s3={storage} usage={usage} active={storageActive} />
          </TabsContent>

          <TabsContent value="team" className="mt-4 grid max-w-4xl gap-4">
            <TeamSettings users={team} roles={roles} me={me} isAdmin={isAdmin} />
          </TabsContent>

          <TabsContent value="security" className="mt-4 grid max-w-2xl gap-4">
            <Card>
              <CardHeader><CardTitle>Your account</CardTitle><CardDescription>Signed in as {user.name} ({user.email}).</CardDescription></CardHeader>
              <form action={pwAction}>
                <CardContent className="grid gap-4">
                  <div className="grid gap-2"><Label htmlFor="cur">Current password</Label><Input id="cur" name="current" type="password" autoComplete="current-password" required /></div>
                  <div className="grid gap-2"><Label htmlFor="npw">New password</Label><Input id="npw" name="next" type="password" autoComplete="new-password" minLength={12} required /></div>
                  {pwState?.error && <p role="alert" className="text-sm text-destructive">{pwState.error}</p>}
                  {pwState?.ok && <p role="status" className="text-sm text-ok">Password changed. Other sessions were signed out.</p>}
                </CardContent>
                <CardFooter className="mt-4"><Button type="submit" disabled={pwBusy}>{pwBusy ? 'Saving…' : 'Change password'}</Button></CardFooter>
              </form>
            </Card>
            <TwoFactorCard enabled={user.twoFactor} />
            <Card>
              <CardHeader><CardTitle>Sessions</CardTitle><CardDescription>Sign out on every device, including this one.</CardDescription></CardHeader>
              <CardFooter><form action={logoutEverywhere}><Button type="submit" variant="outline">Sign out everywhere</Button></form></CardFooter>
            </Card>
            <Card>
              <CardHeader><CardTitle>How secrets are stored</CardTitle></CardHeader>
              <CardContent className="grid gap-2 text-sm text-muted-foreground">
                <p>Passwords: Argon2id hashes. Platform and model keys: AES-256-GCM, with the encryption key derived from APP_SECRET by Argon2id. Keys are never sent back to the browser.</p>
                <p>Changing APP_SECRET makes stored keys unreadable and signs everyone out.</p>
              </CardContent>
            </Card>
          </TabsContent>
        </Tabs>
      </div>
    </>
  );
}
