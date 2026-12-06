'use client';

import { useState } from 'react';
import { toast } from 'sonner';
import { Copy } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';

type Obj = Record<string, unknown>;
const o = (v: unknown): Obj => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Obj) : {});
const show = (v: unknown) => (v === undefined || v === null || v === '' ? '—' : typeof v === 'object' ? JSON.stringify(v) : String(v));

function Rows({ rows }: { rows: [string, unknown][] }) {
  const shown = rows.filter(([, v]) => v !== undefined);
  if (!shown.length) return <p className="text-sm text-muted-foreground">Not set.</p>;
  return (
    <dl className="grid grid-cols-[minmax(0,180px)_minmax(0,1fr)] gap-x-4 gap-y-1.5 text-sm">
      {shown.map(([k, v]) => <div key={k} className="contents"><dt className="text-muted-foreground">{k}</dt><dd className="font-mono text-xs break-words">{show(v)}</dd></div>)}
    </dl>
  );
}

/** A readable view of a platform agent's stored config, with the complete raw JSON underneath. */
export function AgentConfig({ config, platform, fetched }: { config: Obj; platform: string; fetched: string }) {
  const [raw, setRaw] = useState(false);
  const model = o(config.model), voice = o(config.voice), transcriber = o(config.transcriber);
  const messages = (Array.isArray(model.messages) ? model.messages : []) as { role?: string; content?: string }[];
  const system = messages.filter((m) => m.role === 'system').map((m) => m.content).join('\n\n');
  const tools = [...(Array.isArray(model.tools) ? model.tools : []), ...(Array.isArray(config.resolvedTools) ? config.resolvedTools : [])] as Obj[];
  const toolIds = (Array.isArray(model.toolIds) ? model.toolIds : []) as string[];
  const known = new Set(['id', 'orgId', 'name', 'model', 'voice', 'transcriber', 'firstMessage', 'firstMessageMode', 'endCallMessage', 'endCallPhrases', 'voicemailMessage', 'createdAt', 'updatedAt', 'resolvedTools']);
  const other = Object.entries(config).filter(([k]) => !known.has(k));
  const isVapi = platform === 'vapi';
  const json = JSON.stringify(config, null, 2);

  return (
    <div className="grid gap-6">
      <div className="flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
        <Badge variant="outline">{Object.keys(config).length} top-level fields</Badge><Badge variant="outline">{(json.length / 1024).toFixed(1)} KB</Badge><span>Fetched {fetched}. Read-only: this is exactly what the platform returned.</span>
      </div>
      {isVapi && (
        <>
          <div className="grid gap-6 xl:grid-cols-2">
            <Card><CardHeader><CardTitle>Model</CardTitle></CardHeader><CardContent><Rows rows={[['Provider', model.provider], ['Model', model.model], ['Temperature', model.temperature], ['Max tokens', model.maxTokens], ['Emotion recognition', model.emotionRecognitionEnabled], ['Knowledge base', model.knowledgeBaseId ?? model.knowledgeBase]]} /></CardContent></Card>
            <Card><CardHeader><CardTitle>Call flow</CardTitle></CardHeader><CardContent><Rows rows={[['First message mode', config.firstMessageMode], ['First message', config.firstMessage], ['End-call message', config.endCallMessage], ['End-call phrases', config.endCallPhrases], ['Voicemail message', config.voicemailMessage], ['Max duration (s)', config.maxDurationSeconds], ['Silence timeout (s)', config.silenceTimeoutSeconds]]} /></CardContent></Card>
            <Card><CardHeader><CardTitle>Voice</CardTitle></CardHeader><CardContent><Rows rows={Object.entries(voice)} /></CardContent></Card>
            <Card><CardHeader><CardTitle>Transcriber</CardTitle></CardHeader><CardContent><Rows rows={Object.entries(transcriber)} /></CardContent></Card>
          </div>
          <Card>
            <CardHeader><CardTitle>System prompt</CardTitle><CardDescription>{system ? `${system.length.toLocaleString('en-US')} characters` : 'No system message.'}</CardDescription></CardHeader>
            {system && <CardContent><pre className="max-h-[480px] overflow-auto rounded-md bg-muted p-4 font-mono text-xs leading-relaxed whitespace-pre-wrap">{system}</pre></CardContent>}
          </Card>
          <Card>
            <CardHeader><CardTitle>Tools</CardTitle><CardDescription>{tools.length || toolIds.length ? `${tools.length} defined${toolIds.length ? `, ${toolIds.length} attached by id` : ''}` : 'This agent has no tools.'}</CardDescription></CardHeader>
            {tools.length > 0 && <CardContent className="grid gap-2">{tools.map((t, i) => { const f = o(t.function); return <div key={i} className="grid gap-1 rounded-md border p-3 text-sm"><span className="font-mono font-medium">{show(f.name ?? t.name ?? t.type)}</span><span className="text-xs text-muted-foreground">{show(f.description ?? t.description ?? t.error ?? '')}</span></div>; })}</CardContent>}
          </Card>
          {other.length > 0 && <Card><CardHeader><CardTitle>Other settings</CardTitle><CardDescription>Everything else the platform returned.</CardDescription></CardHeader><CardContent><Rows rows={other} /></CardContent></Card>}
        </>
      )}
      <Card>
        <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2">
          <div className="grid gap-1"><CardTitle>Complete config (raw JSON)</CardTitle><CardDescription>Every field, unedited.</CardDescription></div>
          <div className="flex gap-2">
            <Button size="sm" variant="outline" onClick={() => setRaw((v) => !v)}>{raw || !isVapi ? 'Collapse' : 'Show all'}</Button>
            <Button size="sm" variant="outline" onClick={() => { void navigator.clipboard.writeText(json).then(() => toast('Copied'), () => toast.error('Copy failed')); }}><Copy /> Copy</Button>
          </div>
        </CardHeader>
        {(raw || !isVapi) && <CardContent><pre className="max-h-[640px] overflow-auto rounded-md bg-muted p-4 font-mono text-xs leading-relaxed">{json}</pre></CardContent>}
      </Card>
    </div>
  );
}
