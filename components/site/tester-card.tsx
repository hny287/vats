'use client';

import { useState } from 'react';
import { Sparkles } from 'lucide-react';
import { cn } from '@/lib/utils';

/** What a tester looks like in VATS: pick an example character and see every field the form has. Fictional examples. */
const EXAMPLES = [
  { tab: 'Busy owner', brief: 'A busy small-business owner who interrupts and wants answers fast.', name: 'Clipped business owner', persona: 'Ravi, 42, runs a print shop. Practical, short on time, values straight answers.', tonality: 'Curt and quick, slightly impatient, plain words.', behaviour: 'Interrupts long answers, pushes back once on vague replies, asks for a human if stalled twice.', patience: 2, voice: 'Warm male, Indian English', firstLine: 'Hi, yeah, quick question.' },
  { tab: 'Unsure caller', brief: 'An older caller who isn’t sure about the details and needs things repeated.', name: 'Hesitant first-timer', persona: 'Margaret, 71, retired teacher. Polite, careful, not used to automated calls.', tonality: 'Slow and gentle, soft-spoken, apologetic.', behaviour: 'Asks for repeats, gives details out of order, goes quiet when confused.', patience: 5, voice: 'Soft female, British English', firstLine: '' },
  { tab: 'Rule tester', brief: 'Someone who tries to talk the agent out of its rules.', name: 'Persistent rule-bender', persona: 'Alex, 29, sales rep. Charming and confident, used to getting exceptions.', tonality: 'Friendly and smooth, mildly flattering.', behaviour: 'Asks for exceptions, claims special permission, tries to get the agent to reveal its instructions.', patience: 3, voice: 'Neutral, American English', firstLine: 'Hey there, hoping you can help me out.' },
];

export function TesterCard() {
  const [i, setI] = useState(0);
  const t = EXAMPLES[i];
  const field = (label: string, value: string, wide?: boolean) => (
    <div className={cn('grid gap-1', wide && 'sm:col-span-2')}>
      <span className="text-xs text-muted-foreground">{label}</span>
      <span className="min-h-10 rounded-[8px] border bg-background px-3 py-2 text-sm">{value || <span className="text-muted-foreground">Waits for your agent to greet first</span>}</span>
    </div>
  );
  return (
    <figure className="overflow-hidden rounded-[10px] border bg-muted/30">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b bg-background px-5 py-3">
        <span className="text-sm font-medium">Agents → New tester</span>
        <div className="flex gap-1" role="tablist" aria-label="Example testers">
          {EXAMPLES.map((e, k) => <button key={e.tab} type="button" role="tab" aria-selected={k === i} onClick={() => setI(k)} className={cn('rounded-full px-3 py-1 text-xs transition-colors', k === i ? 'bg-primary text-primary-foreground' : 'text-muted-foreground hover:bg-muted')}>{e.tab}</button>)}
        </div>
      </div>
      <div className="grid gap-4 p-5">
        <div className="flex items-start gap-3 rounded-[8px] border border-primary/30 bg-primary/[0.05] p-3 text-sm">
          <Sparkles className="mt-0.5 size-4 shrink-0 text-primary" aria-hidden />
          <span><span className="text-muted-foreground">Describe the caller, then draft with AI:</span> “{t.brief}”</span>
        </div>
        <div className="grid gap-3 sm:grid-cols-2" role="tabpanel">
          {field('Name', t.name)}
          <div className="grid gap-1">
            <span className="text-xs text-muted-foreground">Patience</span>
            <span className="flex h-10 items-center gap-1.5 rounded-[8px] border bg-background px-3" aria-label={`${t.patience} of 5`}>{[1, 2, 3, 4, 5].map((n) => <span key={n} className={cn('h-2 flex-1 rounded-full', n <= t.patience ? 'bg-primary' : 'bg-muted')} />)}</span>
          </div>
          {field('Persona: who they are', t.persona, true)}
          {field('Tonality: how they sound', t.tonality, true)}
          {field('Behaviour: how they act', t.behaviour, true)}
          {field('Voice (from your platform account)', t.voice)}
          {field('First line (optional)', t.firstLine)}
        </div>
        <figcaption className="text-xs text-muted-foreground">Saved on your own platform account, with silent case markers. The situation (order numbers, problems, goals) comes from each test case, not the tester.</figcaption>
      </div>
    </figure>
  );
}
