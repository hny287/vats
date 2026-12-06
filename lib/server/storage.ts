import { createReadStream, existsSync, mkdirSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { Readable } from 'node:stream';
import { AwsClient } from 'aws4fetch';
import { db } from '@/lib/server/db';
import { unseal } from '@/lib/server/vault';

/** Recordings always land on local disk first (the room writes them there); S3, when it is the default store, gets a copy. */
export const RECORDINGS = path.join(process.cwd(), 'data', 'recordings');
export const FILES = ['tester.wav', 'target.wav', 'call.wav'] as const;

export type S3Settings = { endpoint?: string; region?: string; bucket?: string; accessKeyId?: string; secretAccessKey?: string; prefix?: string };

/** The S3 config, only when S3 is the default storage component and it is filled in. */
export async function s3(): Promise<{ client: AwsClient; base: string; prefix: string } | null> {
  const def = await db.selectFrom('components').select('adapter').where('kind', '=', 'storage').where('is_default', '=', true).executeTakeFirst();
  if (def?.adapter !== 's3') return null;
  const c = (((await db.selectFrom('settings').select('value').where('key', '=', 'storage').executeTakeFirst())?.value ?? {}) as { s3?: S3Settings }).s3;
  const secret = c?.secretAccessKey ? unseal(c.secretAccessKey) : null;
  if (!c?.endpoint || !c.bucket || !c.accessKeyId || !secret) return null;
  return {
    client: new AwsClient({ accessKeyId: c.accessKeyId, secretAccessKey: secret, region: c.region || 'us-east-1', service: 's3' }),
    base: `${c.endpoint.replace(/\/$/, '')}/${encodeURIComponent(c.bucket)}`, // path-style works on AWS, R2, MinIO, B2
    prefix: (c.prefix ?? 'vats').replace(/^\/|\/$/g, ''),
  };
}
const keyOf = (prefix: string, runId: string, file: string) => `${prefix ? `${prefix}/` : ''}${runId}/${file}`;

/** Copy a finished run's recordings to S3 (no-op on local disk). Returns how many files went up. */
export async function uploadRecordings(runId: string) {
  const s = await s3();
  if (!s) return 0;
  let n = 0;
  for (const f of FILES) {
    const p = path.join(RECORDINGS, runId, f);
    if (!existsSync(p)) continue;
    const r = await s.client.fetch(`${s.base}/${keyOf(s.prefix, runId, f)}`, { method: 'PUT', body: Readable.toWeb(createReadStream(p)) as ReadableStream, headers: { 'content-type': 'audio/wav', 'content-length': String(statSync(p).size) }, duplex: 'half' } as RequestInit);
    if (!r.ok) throw new Error(`S3 upload of ${f} failed: ${r.status} ${(await r.text()).slice(0, 200)}`);
    n++;
  }
  return n;
}

/** A short-lived link to a recording in S3, for the player when the local copy is gone. */
export async function presigned(runId: string, file: string) {
  const s = await s3();
  if (!s) return null;
  const signed = await s.client.sign(`${s.base}/${keyOf(s.prefix, runId, file)}?X-Amz-Expires=3600`, { method: 'GET', aws: { signQuery: true } });
  return signed.url;
}

/** Make sure a run's recordings are on local disk (rescore needs them), fetching from S3 if they were removed locally. */
export async function ensureLocal(runId: string) {
  const dir = path.join(RECORDINGS, runId);
  if (FILES.slice(0, 2).every((f) => existsSync(path.join(dir, f)))) return;
  const s = await s3();
  if (!s) return;
  mkdirSync(dir, { recursive: true });
  for (const f of FILES) {
    const r = await s.client.fetch(`${s.base}/${keyOf(s.prefix, runId, f)}`);
    if (r.ok) writeFileSync(path.join(dir, f), Buffer.from(await r.arrayBuffer()));
  }
}

export async function deleteRemote(runId: string) {
  const s = await s3();
  if (!s) return;
  for (const f of FILES) await s.client.fetch(`${s.base}/${keyOf(s.prefix, runId, f)}`, { method: 'DELETE' }).catch(() => null);
}

/** Bytes used by local recordings. */
export function localUsage() {
  if (!existsSync(RECORDINGS)) return { bytes: 0, runs: 0 };
  let bytes = 0, runs = 0;
  for (const d of readdirSync(RECORDINGS)) {
    const p = path.join(RECORDINGS, d);
    if (!statSync(p).isDirectory()) continue;
    runs++;
    for (const f of readdirSync(p)) bytes += statSync(path.join(p, f)).size;
  }
  return { bytes, runs };
}
