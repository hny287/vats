'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { saveStorage, testStorage } from '@/lib/server/actions';

export type StorageView = { endpoint: string; region: string; bucket: string; accessKeyId: string; prefix: string; secretSet: boolean };

const size = (b: number) => (b > 1e9 ? `${(b / 1e9).toFixed(2)} GB` : b > 1e6 ? `${(b / 1e6).toFixed(1)} MB` : `${Math.round(b / 1e3)} KB`);

export function StorageSettings({ s3, usage, active }: { s3: StorageView; usage: { bytes: number; runs: number }; active: string }) {
  const router = useRouter();
  const [f, setF] = useState({ ...s3, secretAccessKey: '' }), [busy, setBusy] = useState('');
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement>) => setF((x) => ({ ...x, [k]: e.target.value }));
  return (
    <div className="grid gap-4">
      <Card>
        <CardHeader><CardTitle>Where recordings are kept</CardTitle><CardDescription>Each run writes WAV files to this server&apos;s disk as the call happens. With S3 as the default store (on <Link href="/components#storage" className="underline">Components</Link>), a copy is uploaded when the run ends. Now: <span className="font-medium text-foreground">{active === 's3' ? 'S3-compatible' : 'Local disk'}</span>.</CardDescription></CardHeader>
        <CardContent><div className="flex justify-between border p-3 text-sm"><span>On this server&apos;s disk</span><span className="tabular-nums">{size(usage.bytes)} · {usage.runs} run{usage.runs === 1 ? '' : 's'}</span></div></CardContent>
      </Card>
      <Card>
        <CardHeader><CardTitle>S3-compatible storage</CardTitle><CardDescription>Amazon S3, Cloudflare R2, MinIO, Backblaze B2 and others. {s3.secretSet ? 'A secret key is saved.' : ''}</CardDescription></CardHeader>
        <CardContent className="grid gap-4 md:grid-cols-2">
          <div className="grid gap-2 md:col-span-2"><Label htmlFor="se">Endpoint</Label><Input id="se" value={f.endpoint} onChange={set('endpoint')} placeholder="https://s3.us-east-1.amazonaws.com" /></div>
          <div className="grid gap-2"><Label htmlFor="sb">Bucket</Label><Input id="sb" value={f.bucket} onChange={set('bucket')} /></div>
          <div className="grid gap-2"><Label htmlFor="sr">Region</Label><Input id="sr" value={f.region} onChange={set('region')} placeholder="us-east-1 (auto for R2)" /></div>
          <div className="grid gap-2"><Label htmlFor="sa">Access key ID</Label><Input id="sa" value={f.accessKeyId} onChange={set('accessKeyId')} autoComplete="off" /></div>
          <div className="grid gap-2"><Label htmlFor="ss">Secret access key</Label><Input id="ss" type="password" value={f.secretAccessKey} onChange={set('secretAccessKey')} placeholder={s3.secretSet ? 'Saved. Type to replace.' : ''} autoComplete="new-password" /></div>
          <div className="grid gap-2"><Label htmlFor="sp">Folder (prefix)</Label><Input id="sp" value={f.prefix} onChange={set('prefix')} /></div>
        </CardContent>
        <CardFooter className="gap-2">
          <Button disabled={!!busy} onClick={async () => { setBusy('save'); const r = await saveStorage(f); setBusy(''); if (!r.ok) { toast.error(r.error); return; } toast.success('S3 settings saved'); setF((x) => ({ ...x, secretAccessKey: '' })); router.refresh(); }}>{busy === 'save' ? 'Saving…' : 'Save'}</Button>
          <Button variant="outline" disabled={!!busy} onClick={async () => { setBusy('test'); const r = await testStorage(); setBusy(''); if (r.ok) toast.success(r.data ?? 'S3 works'); else toast.error(r.error); }}>{busy === 'test' ? 'Testing…' : 'Test'}</Button>
        </CardFooter>
      </Card>
    </div>
  );
}
