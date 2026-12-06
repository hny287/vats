'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { PageHeader } from '@/components/vats/page-header';
import { ConnStatus } from '@/components/vats/bits';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { cn } from '@/lib/utils';

type Rooms = { up: boolean; url?: string; ms?: number; error?: string; rooms: { name: string; createdAt: number; participants: { identity: string; joinedAt: number; tracks: { sid: string; muted: boolean }[] }[] }[] };
const ago = (ms: number) => { const s = Math.max(0, Math.round((Date.now() - ms) / 1000)); return s < 60 ? `${s} s ago` : `${Math.floor(s / 60)} min ago`; };

export default function RoomsPage() {
  const [d, setD] = useState<Rooms | null>(null);
  useEffect(() => {
    let stop = false;
    const poll = async () => { try { const r = await fetch('/api/rooms', { cache: 'no-store' }); if (!stop) setD(await r.json()); } catch {} if (!stop) setTimeout(poll, 2000); };
    void poll();
    return () => { stop = true; };
  }, []);
  const parts = d?.rooms.reduce((a, r) => a + r.participants.length, 0) ?? 0;
  return (
    <>
      <PageHeader title="LiveKit rooms" description="The LiveKit server runs in its own Docker container (vats-livekit). Each run gets one room: tester, target and the observer, each on its own track. Refreshes every 2 s." />
      <div className="grid gap-6 p-4 md:p-8">
        <div className="grid grid-cols-2 gap-4 xl:grid-cols-4">
          {[['Server', d ? <ConnStatus key="s" status={d.up ? 'ok' : 'error'} label={d.up ? `running · ${d.ms} ms` : 'unreachable'} /> : 'checking…'], ['Address', d?.url ?? '—'], ['Active rooms', `${d?.rooms.length ?? 0}`], ['Participants', `${parts}`]].map(([k, v]) => (
            <Card key={k as string} className="gap-1 py-4"><CardContent className="grid gap-1"><span className="text-xs text-muted-foreground">{k}</span><span className="truncate font-mono text-sm font-medium">{v}</span></CardContent></Card>
          ))}
        </div>
        {d?.error && <p className="text-sm text-destructive">{d.error}</p>}
        {d && d.rooms.length === 0 && d.up && <Card className="py-10"><CardContent className="text-center text-muted-foreground">No rooms open. A room appears here while a run is live.</CardContent></Card>}
        {d?.rooms.map((r) => {
          const runId = r.name.replace(/^run-/, '');
          return (
            <Card key={r.name}>
              <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2">
                <div className="grid gap-1"><CardTitle className="font-mono text-base">{r.name}</CardTitle><CardDescription>Opened {ago(r.createdAt)}</CardDescription></div>
                {r.name.startsWith('run-') && <Button size="sm" variant="outline" asChild><Link href={`/runs/${runId}`}>Live view</Link></Button>}
              </CardHeader>
              <CardContent className="px-0">
                <Table>
                  <TableHeader><TableRow><TableHead className="pl-6">Participant</TableHead><TableHead>Role</TableHead><TableHead>Tracks</TableHead><TableHead className="pr-6">Joined</TableHead></TableRow></TableHeader>
                  <TableBody>
                    {r.participants.map((p) => (
                      <TableRow key={p.identity}>
                        <TableCell className={cn('pl-6 font-medium', p.identity === 'tester' && 'text-tester', p.identity === 'target' && 'text-target')}>{p.identity}</TableCell>
                        <TableCell><Badge variant="outline">{p.identity === 'observer' ? 'recorder + VAD' : 'bridge'}</Badge></TableCell>
                        <TableCell className="font-mono text-xs">{p.tracks.length ? p.tracks.map((t) => t.sid).join(', ') : 'listens only'}</TableCell>
                        <TableCell className="pr-6 text-muted-foreground">{ago(p.joinedAt)}</TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </CardContent>
            </Card>
          );
        })}
      </div>
    </>
  );
}
