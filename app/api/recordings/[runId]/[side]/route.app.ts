import { createReadStream, statSync } from 'node:fs';
import path from 'node:path';
import { Readable } from 'node:stream';
import { can, currentUser } from '@/lib/server/auth';
import { presigned } from '@/lib/server/storage';

export const dynamic = 'force-dynamic';
const ROOT = path.join(process.cwd(), 'data', 'recordings');

export async function GET(_: Request, { params }: { params: Promise<{ runId: string; side: string }> }) {
  if (!can(await currentUser(), 'run', 'read')) return new Response('Not signed in.', { status: 401 });
  const { runId, side } = await params;
  if (!/^[0-9a-f-]{8,64}$/i.test(runId) || !['tester', 'target', 'call'].includes(side)) return new Response('Not found.', { status: 404 });
  const file = path.join(ROOT, runId, `${side}.wav`);
  try {
    const { size } = statSync(file);
    return new Response(Readable.toWeb(createReadStream(file)) as ReadableStream, { headers: { 'content-type': 'audio/wav', 'content-length': String(size), 'cache-control': 'private, max-age=3600', 'content-disposition': `inline; filename="${runId.slice(0, 8)}-${side}.wav"` } });
  } catch {
    // Removed locally (retention) but copied to S3: send the player to a short-lived S3 link.
    const url = await presigned(runId, `${side}.wav`).catch(() => null);
    if (url) return Response.redirect(url, 302);
    return new Response('No recording for this run.', { status: 404 });
  }
}
