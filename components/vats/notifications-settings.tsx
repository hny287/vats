'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { toast } from 'sonner';
import { Copy, Pencil, Plus, Send, Trash2 } from 'lucide-react';
import { ConnStatus } from '@/components/vats/bits';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from '@/components/ui/card';
import { Checkbox } from '@/components/ui/checkbox';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { addWebhook, clearSlack, deleteWebhook, saveNotify, testNotifications, updateWebhook } from '@/lib/server/actions';

const EVENTS = [['run.finished', 'Run finished'], ['run.failed', 'Run failed'], ['regression.opened', 'Regression opened']] as const;
type Hook = { id: string; url: string; events: string[]; status: string; last: string };
export type NotifyView = { slack: { set: boolean; events: string[] }; email: { host: string; port: number; user: string; passSet: boolean; from: string; to: string; events: string[] } };

function EventPicks({ value, onChange }: { value: string[]; onChange: (v: string[]) => void }) {
  return (
    <div className="flex flex-wrap gap-4">
      {EVENTS.map(([id, label]) => (
        <label key={id} className="flex items-center gap-2 text-sm">
          <Checkbox checked={value.includes(id)} onCheckedChange={(v) => onChange(v ? [...value, id] : value.filter((x) => x !== id))} /> {label}
        </label>
      ))}
    </div>
  );
}

/** Adds a webhook, or with `hook` edits one (URL and events; the signing secret stays). */
function AddWebhook({ hook }: { hook?: Hook }) {
  const router = useRouter();
  const [open, setOpen] = useState(false), [url, setUrl] = useState(hook?.url ?? ''), [events, setEvents] = useState<string[]>(hook?.events ?? ['run.finished', 'run.failed', 'regression.opened']);
  const [secret, setSecret] = useState(''), [busy, setBusy] = useState(false);
  return (
    <Dialog open={open} onOpenChange={(o) => { setOpen(o); if (!o) { setSecret(''); if (!hook) setUrl(''); } }}>
      <DialogTrigger asChild>{hook ? <Button size="icon-sm" variant="ghost" aria-label={`Edit webhook ${hook.url}`}><Pencil /></Button> : <Button variant="outline" className="justify-self-start"><Plus /> Add webhook</Button>}</DialogTrigger>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader><DialogTitle>{hook ? 'Edit webhook' : 'Add a webhook'}</DialogTitle><DialogDescription>VATS POSTs JSON to this URL for the events you pick, signed with a secret so you can check it came from VATS.</DialogDescription></DialogHeader>
        {secret ? (
          <div className="grid gap-2 text-sm">
            <span>Copy the signing secret now. It won&apos;t be shown again.</span>
            <code className="bg-muted p-2 font-mono text-xs break-all">{secret}</code>
            <p className="text-xs text-muted-foreground">Each request has <span className="font-mono">X-VATS-Signature: sha256=…</span>, the HMAC-SHA256 of the raw body with this secret, and <span className="font-mono">X-VATS-Event</span>.</p>
            <Button size="sm" variant="outline" className="justify-self-start" onClick={() => void navigator.clipboard.writeText(secret).then(() => toast('Copied'))}><Copy /> Copy secret</Button>
          </div>
        ) : (
          <div className="grid gap-4">
            <div className="grid gap-2"><Label htmlFor="wh">URL</Label><Input id="wh" value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://ci.example.com/hooks/vats" /></div>
            <div className="grid gap-2"><Label>Events</Label><EventPicks value={events} onChange={setEvents} /></div>
          </div>
        )}
        <DialogFooter>
          {secret ? <Button onClick={() => setOpen(false)}>Done</Button> : <Button disabled={busy || !url.trim() || !events.length} onClick={async () => {
            setBusy(true);
            if (hook) { const r = await updateWebhook({ id: hook.id, url, events }); setBusy(false); if (!r.ok) { toast.error(r.error); return; } toast.success('Webhook saved'); setOpen(false); router.refresh(); return; }
            const r = await addWebhook({ url, events }); setBusy(false);
            if (!r.ok) { toast.error(r.error); return; }
            setSecret(String(r.data)); router.refresh();
          }}>{busy ? 'Saving…' : hook ? 'Save' : 'Add webhook'}</Button>}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export function NotificationsSettings({ hooks, notify }: { hooks: Hook[]; notify: NotifyView }) {
  const router = useRouter();
  const [slackUrl, setSlackUrl] = useState(''), [slackEvents, setSlackEvents] = useState(notify.slack.set ? notify.slack.events : ['run.failed', 'regression.opened']);
  const [mail, setMail] = useState({ ...notify.email, pass: '', events: notify.email.host ? notify.email.events : ['run.failed', 'regression.opened'] });
  const [busy, setBusy] = useState(''), m = (k: keyof typeof mail) => (e: React.ChangeEvent<HTMLInputElement>) => setMail((x) => ({ ...x, [k]: k === 'port' ? Number(e.target.value) : e.target.value }));
  const save = async () => {
    setBusy('save');
    const r = await saveNotify({ slackUrl, slackEvents, email: { host: mail.host, port: mail.port, user: mail.user, pass: mail.pass, from: mail.from, to: mail.to, events: mail.events } });
    setBusy('');
    if (!r.ok) { toast.error(r.error); return; }
    toast.success('Notifications saved'); setSlackUrl(''); setMail((x) => ({ ...x, pass: '' })); router.refresh();
  };
  return (
    <div className="grid gap-6">
      <Card className="py-0">
        <Table>
          <TableHeader><TableRow><TableHead>Webhook URL</TableHead><TableHead>Events</TableHead><TableHead>Status</TableHead><TableHead>Last delivery</TableHead><TableHead /></TableRow></TableHeader>
          <TableBody>
            {hooks.length === 0 && <TableRow><TableCell colSpan={5} className="py-8 text-center text-muted-foreground">No webhooks yet.</TableCell></TableRow>}
            {hooks.map((w) => (
              <TableRow key={w.id}>
                <TableCell className="max-w-xs truncate font-mono text-xs">{w.url}</TableCell>
                <TableCell><div className="flex flex-wrap gap-1">{w.events.map((e) => <Badge key={e} variant="secondary">{e}</Badge>)}</div></TableCell>
                <TableCell><ConnStatus status={w.status === 'ok' ? 'ok' : w.status === 'error' ? 'error' : 'untested'} /></TableCell>
                <TableCell className="text-xs text-muted-foreground">{w.last === '—' ? '—' : new Date(w.last).toLocaleString()}</TableCell>
                <TableCell className="text-right whitespace-nowrap"><AddWebhook hook={w} /><Button size="icon-sm" variant="ghost" aria-label={`Remove webhook ${w.url}`} onClick={async () => { const r = await deleteWebhook(w.id); if (!r.ok) toast.error(r.error); else { toast('Webhook removed'); router.refresh(); } }}><Trash2 /></Button></TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </Card>
      <AddWebhook />

      <Card>
        <CardHeader><CardTitle>Slack</CardTitle><CardDescription>Posts to one channel through a Slack Incoming Webhook. {notify.slack.set ? 'A webhook URL is saved.' : 'Not set up.'}</CardDescription></CardHeader>
        <CardContent className="grid gap-4">
          <div className="grid gap-2"><Label htmlFor="sl">Incoming Webhook URL</Label><Input id="sl" value={slackUrl} onChange={(e) => setSlackUrl(e.target.value)} placeholder={notify.slack.set ? 'Saved. Paste a new one to replace it.' : 'https://hooks.slack.com/services/…'} /></div>
          <div className="grid gap-2"><Label>Events</Label><EventPicks value={slackEvents} onChange={setSlackEvents} /></div>
        </CardContent>
        {notify.slack.set && <CardFooter><Button variant="ghost" size="sm" onClick={async () => { const r = await clearSlack(); if (r.ok) { toast('Slack removed'); router.refresh(); } }}>Remove Slack</Button></CardFooter>}
      </Card>

      <Card>
        <CardHeader><CardTitle>Email</CardTitle><CardDescription>Sent through your SMTP server.</CardDescription></CardHeader>
        <CardContent className="grid gap-4 md:grid-cols-2">
          <div className="grid gap-2"><Label htmlFor="mh">SMTP host</Label><Input id="mh" value={mail.host} onChange={m('host')} placeholder="smtp.example.com" /></div>
          <div className="grid gap-2"><Label htmlFor="mp">Port</Label><Input id="mp" type="number" value={mail.port} onChange={m('port')} /></div>
          <div className="grid gap-2"><Label htmlFor="mu">User</Label><Input id="mu" value={mail.user} onChange={m('user')} autoComplete="off" /></div>
          <div className="grid gap-2"><Label htmlFor="mw">Password</Label><Input id="mw" type="password" value={mail.pass} onChange={m('pass')} placeholder={notify.email.passSet ? 'Saved. Type to replace.' : ''} autoComplete="new-password" /></div>
          <div className="grid gap-2"><Label htmlFor="mf">From</Label><Input id="mf" value={mail.from} onChange={m('from')} placeholder="vats@example.com" /></div>
          <div className="grid gap-2"><Label htmlFor="mt">To (comma separated)</Label><Input id="mt" value={mail.to} onChange={m('to')} placeholder="qa@example.com" /></div>
          <div className="grid gap-2 md:col-span-2"><Label>Events</Label><EventPicks value={mail.events} onChange={(events) => setMail((x) => ({ ...x, events }))} /></div>
        </CardContent>
      </Card>

      <div className="flex flex-wrap gap-2">
        <Button disabled={!!busy} onClick={save}>{busy === 'save' ? 'Saving…' : 'Save Slack and email'}</Button>
        <Button variant="outline" disabled={!!busy} onClick={async () => { setBusy('test'); const r = await testNotifications(); setBusy(''); if (r.ok) toast.success('Test sent', { description: r.data }); else toast.error(r.error); router.refresh(); }}><Send /> {busy === 'test' ? 'Sending…' : 'Send a test'}</Button>
      </div>
    </div>
  );
}
