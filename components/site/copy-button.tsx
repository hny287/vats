'use client';

import { useState } from 'react';
import { Check, Copy } from 'lucide-react';

/** Copy a code block's text. Sits in the block's top-right corner; says "Copied" for 2 s. */
export function CopyButton({ text, label = 'Copy' }: { text: string; label?: string }) {
  const [done, setDone] = useState(false);
  const copy = async () => {
    try { await navigator.clipboard.writeText(text); }
    catch {
      // No clipboard access (plain http, old browser): fall back to a hidden textarea and execCommand.
      const t = document.createElement('textarea'); t.value = text; t.style.position = 'fixed'; t.style.opacity = '0';
      document.body.appendChild(t); t.select(); try { document.execCommand('copy'); } finally { t.remove(); }
    }
    setDone(true); setTimeout(() => setDone(false), 2000);
  };
  return (
    <button type="button" onClick={() => void copy()} aria-label={done ? 'Copied' : `${label} to the clipboard`}
      className="absolute top-2.5 right-2.5 inline-flex h-8 items-center gap-1.5 rounded-md border border-white/15 bg-white/5 px-2.5 text-xs text-white/80 backdrop-blur transition-colors hover:bg-white/15 hover:text-white focus-visible:outline-2 focus-visible:outline-[#78a9ff]">
      {done ? <><Check className="size-3.5" aria-hidden /> Copied</> : <><Copy className="size-3.5" aria-hidden /> {label}</>}
    </button>
  );
}
