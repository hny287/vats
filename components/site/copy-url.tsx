'use client';

import { useState } from 'react';
import { Check, Copy, ExternalLink } from 'lucide-react';
import { Mark, siGithub } from '@/components/site/logos';

/** A URL bar for the repository: the whole address, a Copy button, and a link to open it. */
export function CopyUrl({ url }: { url: string }) {
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    try { await navigator.clipboard.writeText(url); } catch {
      // Clipboard API unavailable (http, old browser): select the text so Ctrl/Cmd+C works.
      const el = document.getElementById('repo-url') as HTMLInputElement | null; el?.select(); return;
    }
    setCopied(true); setTimeout(() => setCopied(false), 2000);
  };
  return (
    <div className="flex h-12 w-full max-w-2xl items-center overflow-hidden rounded-[10px] border bg-background shadow-sm focus-within:ring-2 focus-within:ring-primary/30">
      <span className="grid h-full place-items-center border-r px-3 text-foreground"><Mark icon={siGithub} className="size-5" /></span>
      <input id="repo-url" readOnly value={url} aria-label="GitHub repository address" onFocus={(e) => e.currentTarget.select()}
        className="h-full min-w-0 flex-1 bg-transparent px-3 font-mono text-sm text-foreground outline-none" />
      <button type="button" onClick={() => void copy()} aria-label="Copy the repository address"
        className="inline-flex h-full items-center gap-2 border-l px-4 text-sm font-medium text-primary transition-colors hover:bg-muted dark:text-[#78a9ff]">
        {copied ? <><Check className="size-4" aria-hidden /> Copied</> : <><Copy className="size-4" aria-hidden /> Copy</>}
      </button>
      <a href={url} target="_blank" rel="noopener noreferrer" aria-label="Open the repository on GitHub" className="grid h-full place-items-center border-l px-3 text-muted-foreground transition-colors hover:bg-muted hover:text-foreground">
        <ExternalLink className="size-4" aria-hidden />
      </a>
      <span className="sr-only" aria-live="polite">{copied ? 'Copied to the clipboard' : ''}</span>
    </div>
  );
}
