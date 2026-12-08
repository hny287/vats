'use client';

import { useState } from 'react';
import { Ban, Database, HardDrive, KeyRound, Lock, Server } from 'lucide-react';
import { cn } from '@/lib/utils';

/**
 * "Your data stays yours", drawn: your server in the middle holding everything, the only connections going out to
 * services you chose (each says exactly what it receives), and the ones that never happen, crossed out.
 * Select a connection to see what crosses it.
 */
const OUT: { id: string; to: string; what: string; when: string }[] = [
  { id: 'platforms', to: 'Your voice platforms', what: 'Requests to start the tester’s and your agent’s sessions, then the call audio both ways. Afterwards: their transcript and cost.', when: 'Every run and Talk session' },
  { id: 'judge', to: 'Your judge model', what: 'The transcript of each case and the rubric, to pick a level. No audio, no keys, nothing else.', when: 'Scoring and the run summary' },
  { id: 'stt', to: 'Your speech-to-text', what: 'The recording of each side, only if a scoring sheet asks for your own transcript.', when: 'Optional' },
  { id: 'notify', to: 'Your notifications', what: 'Run finished or failed, regression opened: title, score and a link back to your VATS.', when: 'Optional' },
  { id: 's3', to: 'Your S3 bucket', what: 'A copy of the recordings.', when: 'Optional' },
  { id: 'tls', to: 'Let’s Encrypt', what: 'Your domain name, to issue the HTTPS certificate.', when: 'With the bundled Caddy' },
];
const NEVER = ['The VATS authors', 'Analytics or telemetry', 'Any other third party'];
const KEPT = [[Database, 'Runs, transcripts, scores, settings'], [HardDrive, 'Recordings of every call'], [KeyRound, 'Keys, encrypted at rest'], [Lock, 'People, roles, audit log']] as const;

export function DataBoundary() {
  const [sel, setSel] = useState<string>('judge');
  const cur = OUT.find((o) => o.id === sel)!;
  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_auto_minmax(0,1.2fr)] lg:items-stretch">
      {/* inside */}
      <div className="grid content-start gap-4 rounded-[10px] border-2 border-primary bg-primary/[0.04] p-6">
        <p className="flex items-center gap-2 text-lg"><Server className="size-5 text-primary" aria-hidden /> Your server</p>
        <ul className="grid gap-2 text-sm">
          {KEPT.map(([Icon, t]) => <li key={t} className="flex items-center gap-3 rounded-[8px] border bg-background px-3 py-2.5"><Icon className="size-4 shrink-0 text-primary" aria-hidden />{t}</li>)}
        </ul>
        <p className="text-xs text-muted-foreground">Usage reporting in Next.js, Mastra and Better Auth is switched off in the code.</p>
      </div>

      <div className="hidden items-center text-muted-foreground lg:flex" aria-hidden>→</div>

      {/* outside */}
      <div className="grid content-start gap-3">
        <p className="text-sm text-muted-foreground">Leaves your server only to what you connect. Select one:</p>
        <div className="grid gap-2 sm:grid-cols-2" role="listbox" aria-label="Outbound connections">
          {OUT.map((o) => (
            <button key={o.id} type="button" role="option" aria-selected={sel === o.id} onClick={() => setSel(o.id)} onMouseEnter={() => setSel(o.id)}
              className={cn('flex items-center justify-between gap-2 rounded-[8px] border px-3 py-2.5 text-left text-sm transition-colors', sel === o.id ? 'border-primary bg-primary text-primary-foreground' : 'bg-background hover:border-primary')}>
              {o.to}<span className={cn('text-[11px]', sel === o.id ? 'text-primary-foreground/80' : 'text-muted-foreground')}>{o.when}</span>
            </button>
          ))}
        </div>
        <div className="rounded-[10px] border bg-background p-4 text-sm" aria-live="polite">
          <p className="font-medium">What {cur.to.replace(/^Your /, 'your ')} receives</p>
          <p className="mt-1 text-muted-foreground">{cur.what}</p>
        </div>
        <div className="grid gap-2 sm:grid-cols-3">
          {NEVER.map((n) => <div key={n} className="flex items-center gap-2 rounded-[8px] border border-dashed px-3 py-2.5 text-sm text-muted-foreground line-through decoration-destructive/70"><Ban className="size-4 shrink-0 text-destructive no-underline" aria-hidden />{n}</div>)}
        </div>
      </div>
    </div>
  );
}
