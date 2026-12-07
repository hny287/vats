'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Row, Section } from '@/components/vats/settings-ui';
import { Input } from '@/components/ui/input';
import { saveStorage, testStorage } from '@/lib/server/actions';

export type StorageView = { endpoint: string; region: string; bucket: string; accessKeyId: string; prefix: string; secretSet: boolean };

const size = (b: number) => (b > 1e9 ? `${(b / 1e9).toFixed(2)} GB` : b > 1e6 ? `${(b / 1e6).toFixed(1)} MB` : `${Math.round(b / 1e3)} KB`);

export function StorageSettings({ s3, usage, active }: { s3: StorageView; usage: { bytes: number; runs: number }; active: string }) {
  const router = useRouter();
  const [f, setF] = useState({ ...s3, secretAccessKey: '' }), [busy, setBusy] = useState('');
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement>) => setF((x) => ({ ...x, [k]: e.target.value }));
  return (
    <>
      <Section title="Where recordings are kept" description={<>Each run writes WAV files to this server&apos;s disk as the call happens. With S3 as the default store (set in <Link href="/components#storage" className="text-primary underline-offset-4 hover:underline">Components</Link>), a copy is uploaded when the run ends.</>}>
        <Row label="In use"><span className="text-sm">{active === 's3' ? 'S3-compatible storage' : 'Local disk'}</span></Row>
        <Row label="On this server's disk"><span className="text-sm tabular-nums">{size(usage.bytes)} · {usage.runs} run{usage.runs === 1 ? '' : 's'}</span></Row>
      </Section>
      <Section title="S3-compatible storage" description={`Amazon S3, Cloudflare R2, MinIO, Backblaze B2 and others.${s3.secretSet ? ' A secret key is saved.' : ''}`}
        footer={<>
          <Button disabled={!!busy} onClick={async () => { setBusy('save'); const r = await saveStorage(f); setBusy(''); if (!r.ok) { toast.error(r.error); return; } toast.success('S3 settings saved'); setF((x) => ({ ...x, secretAccessKey: '' })); router.refresh(); }}>{busy === 'save' ? 'Saving…' : 'Save'}</Button>
          <Button variant="outline" disabled={!!busy} onClick={async () => { setBusy('test'); const r = await testStorage(); setBusy(''); if (r.ok) toast.success(r.data ?? 'S3 works'); else toast.error(r.error); }}>{busy === 'test' ? 'Testing…' : 'Test'}</Button>
        </>}>
        <Row label="Endpoint" htmlFor="se"><Input id="se" value={f.endpoint} onChange={set('endpoint')} placeholder="https://s3.us-east-1.amazonaws.com" /></Row>
        <Row label="Bucket and region" hint="Region is auto for R2.">
          <div className="grid grid-cols-2 gap-2"><Input id="sb" aria-label="Bucket" value={f.bucket} onChange={set('bucket')} placeholder="bucket" /><Input id="sr" aria-label="Region" value={f.region} onChange={set('region')} placeholder="us-east-1" /></div>
        </Row>
        <Row label="Access key ID" htmlFor="sa"><Input id="sa" value={f.accessKeyId} onChange={set('accessKeyId')} autoComplete="off" /></Row>
        <Row label="Secret access key" htmlFor="ss" hint={s3.secretSet ? 'Saved. Type to replace it.' : undefined}><Input id="ss" type="password" value={f.secretAccessKey} onChange={set('secretAccessKey')} autoComplete="new-password" /></Row>
        <Row label="Folder" htmlFor="sp" hint="Prefix for every file VATS uploads."><Input id="sp" value={f.prefix} onChange={set('prefix')} /></Row>
      </Section>
    </>
  );
}
