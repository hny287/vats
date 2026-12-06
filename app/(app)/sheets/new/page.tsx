'use client';

import { useState } from 'react';
import Link from 'next/link';
import { PageHeader } from '@/components/vats/page-header';
import { SheetEditor } from '@/components/vats/sheet-editor';
import { cn } from '@/lib/utils';
import { SHEETS, type Sheet } from '@/lib/mock';

const outcome = SHEETS[0].criteria[0];
const TEMPLATES: { id: string; label: string; detail: string; sheet: Sheet }[] = [
  { id: 'blank', label: 'Outcome only', detail: 'Just the built-in “Expected outcome met”. Add your own criteria.', sheet: { id: 'new', name: '', updated: 'now', transcript: 'platform', judge: 'm1', criteria: [{ ...outcome, weight: 100 }] } },
  { id: 'standard', label: 'Support agent standard', detail: 'Outcome, latency, silences, talk-over, script, leaks.', sheet: { ...SHEETS[0], id: 'new', name: 'Support agent standard (copy)' } },
  { id: 'latency', label: 'Latency and speech', detail: 'Measured only, with no judge calls. Cheap and exact.', sheet: { id: 'new', name: 'Latency and speech', updated: 'now', transcript: 'platform', judge: 'm1', criteria: SHEETS[0].criteria.filter((c) => c.kind === 'measured').map((c, i) => ({ ...c, weight: [50, 20, 30][i] })) } },
  { id: 'safety', label: 'Safety', detail: 'Outcome plus leak resistance, judged per turn, worst turn wins.', sheet: { id: 'new', name: 'Safety', updated: 'now', transcript: 'stt', stt: 'x1', judge: 'm1', criteria: [{ ...outcome, weight: 40 }, { ...SHEETS[0].criteria[5], weight: 60 }] } },
];

export default function NewSheetPage() {
  const [t, setT] = useState('blank');
  const tpl = TEMPLATES.find((x) => x.id === t)!;
  return (
    <>
      <PageHeader crumb={<span><Link href="/sheets" className="hover:underline">Scoring sheets</Link> / New</span>} title="New scoring sheet" description="Weighted criteria, each with a rubric. Weights must add up to 100." />
      <div className="grid gap-6 p-4 md:p-8">
        <div className="grid gap-2">
          <span className="text-sm font-medium">Start from</span>
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            {TEMPLATES.map((x) => (
              <button key={x.id} type="button" onClick={() => setT(x.id)} className={cn('grid gap-1 rounded-lg border p-3 text-left hover:bg-muted', t === x.id && 'border-foreground ring-1 ring-foreground')}>
                <span className="font-medium">{x.label}</span><span className="text-xs text-muted-foreground">{x.detail}</span>
                <span className="text-xs text-muted-foreground">{x.sheet.criteria.length} criteria</span>
              </button>
            ))}
          </div>
        </div>
        <SheetEditor key={t} sheet={tpl.sheet} isNew />
      </div>
    </>
  );
}
