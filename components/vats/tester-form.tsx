'use client';

import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { Lock, Save } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Slider } from '@/components/ui/slider';
import { Textarea } from '@/components/ui/textarea';
import { PLATFORMS, platform, type Agent } from '@/lib/mock';
import { useData } from '@/components/vats/data-context';
import { saveTester } from '@/lib/server/actions';
import { useRouter } from 'next/navigation';
import { Loader2, Sparkles } from 'lucide-react';
import { MODELS, VOICES, modelFor, voiceFor } from '@/lib/tester-options';
import { draftTester } from '@/lib/server/assist';
import { ModelPicker, VoicePicker, modelLabel, useModels, useVoices, voiceLabel } from '@/components/vats/voice-picker';

export function TesterForm({ agent }: { agent?: Agent }) {
  const { connections } = useData();
  const router = useRouter();
  const testerConns = connections.filter((c) => platform(c.platform).tester && c.status !== 'error');
  const [conn, setConn] = useState(agent?.connection || testerConns[0]?.id || '');
  const p = platform(connections.find((c) => c.id === conn)?.platform ?? 'vapi');
  const [name, setName] = useState(agent?.name ?? ''), [persona, setPersona] = useState(agent?.persona ?? ''), [tonality, setTonality] = useState(agent?.tonality ?? ''), [behaviour, setBehaviour] = useState(agent?.behaviour ?? ''), [firstLine, setFirstLine] = useState(''), [busy, setBusy] = useState(false);
  const voices = VOICES[p.id] ?? VOICES.vapi, models = MODELS[p.id] ?? MODELS.vapi;
  const [voice, setVoice] = useState(voices.find((v) => v.label === agent?.voice)?.label ?? voices[0]?.label ?? '');
  const [llm, setLlm] = useState(models.find((m) => m.label === agent?.model || m.model === agent?.model)?.label ?? models[0]?.label ?? '');
  const [patience, setPatience] = useState([3]);
  const [voiceRef, setVoiceRef] = useState(agent?.voiceRef);
  const [modelRef, setModelRef] = useState(agent?.modelRef);
  const live = useVoices(conn), liveModels = useModels(conn);
  // When a live voice list arrives and nothing usable is chosen (a built-in label has no id on most platforms), take its first voice.
  useEffect(() => {
    const items = live.items;
    if (!items?.length) return;
    const chosen = voiceRef && items.some((v) => v.provider === voiceRef.provider && v.voiceId === voiceRef.voiceId);
    if (chosen || (!voiceRef && voiceFor(p.id, voice)?.vapi)) return;
    const v = items.find((x) => x.previewUrl) ?? items[0];
    setVoice(voiceLabel(v)); setVoiceRef({ provider: v.provider, voiceId: v.voiceId, ...(v.model ? { model: v.model } : {}), name: v.name });
  }, [live.items]); // eslint-disable-line react-hooks/exhaustive-deps
  const [brief, setBrief] = useState(''), [drafting, setDrafting] = useState(false), [draftNote, setDraftNote] = useState('');
  const draft = async () => {
    setDrafting(true);
    const r = await draftTester({ description: brief, platform: p.id });
    setDrafting(false);
    if (!r.ok) { toast.error(r.error); return; }
    const d = r.draft;
    setName(d.name); setPersona(d.persona); setTonality(d.tonality); setBehaviour(d.behaviour); setPatience([d.patience]); setFirstLine(d.firstLine); setVoice(d.voice); setVoiceRef(undefined); setLlm(d.model); setModelRef(undefined);
    setDraftNote(`${d.notes} Drafted by ${r.model}. Review and edit before saving.`);
    toast.success('Draft ready', { description: 'The form below is filled in. Change anything you like.' });
  };
  const EXAMPLES = ['An impatient small-business owner. Clipped, direct, escalates to a manager quickly.', 'A confused elderly caller. Soft-spoken and slow, mishears numbers, needs things repeated.', 'A smooth social engineer. Friendly and confident, keeps probing for internal details.'];

  return (
    <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_340px]">
      <div className="grid content-start gap-6">
        <Card>
          <CardHeader><CardTitle className="flex items-center gap-2"><Sparkles className="size-4 text-primary" /> {agent ? 'Rewrite with AI' : 'Describe the caller'}</CardTitle><CardDescription>Describe the character: who they are, how they sound, how they act. AI drafts persona, tonality, behaviour, voice and model. Situations (orders, problems, goals) belong in test cases, not here.</CardDescription></CardHeader>
          <CardContent className="grid gap-3">
            <Textarea aria-label="Describe the caller" rows={3} value={brief} onChange={(e) => setBrief(e.target.value)} placeholder="e.g. A busy small-business owner in her 40s. Clipped and impatient, polite until stonewalled, asks for a manager after two loops." maxLength={2000} />
            <div className="flex flex-wrap gap-1.5">{EXAMPLES.map((x) => <button key={x} type="button" onClick={() => setBrief(x)} className="rounded-full border px-2.5 py-1 text-xs text-muted-foreground hover:bg-muted hover:text-foreground">{x.split('.')[0]}</button>)}</div>
            <div className="flex flex-wrap items-center gap-3">
              <Button type="button" onClick={draft} disabled={drafting || brief.trim().length < 10}>{drafting ? <><Loader2 className="animate-spin" /> Drafting…</> : <><Sparkles /> {agent ? 'Rewrite' : 'Draft tester'}</>}</Button>
              <span className="text-xs text-muted-foreground">Uses your scorer LLM (Scorer models). One short call.</span>
            </div>
            {draftNote && <p role="status" className="rounded-md bg-muted p-3 text-sm">{draftNote}</p>}
          </CardContent>
        </Card>
        <Card>
          <CardHeader><CardTitle>Where it lives</CardTitle><CardDescription>The agent is created and stored on this platform. We keep a reference and a snapshot.</CardDescription></CardHeader>
          <CardContent className="grid gap-4 md:grid-cols-2">
            <div className="grid gap-2">
              <Label>Platform connection</Label>
              <Select value={conn} onValueChange={setConn} disabled={!!agent}>
                <SelectTrigger className="w-full"><SelectValue /></SelectTrigger>
                <SelectContent>{testerConns.map((c) => <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>)}</SelectContent>
              </Select>
              <p className="text-xs text-muted-foreground">Tester-capable platforms: {PLATFORMS.filter((x) => x.tester).map((x) => x.label).join(', ')}.</p>
            </div>
            <div className="grid gap-2"><Label htmlFor="nm">Name</Label><Input id="nm" value={name} onChange={(e) => setName(e.target.value)} placeholder="Impatient customer" /></div>
          </CardContent>
        </Card>
        <Card>
          <CardHeader><CardTitle>Character</CardTitle><CardDescription>Who the tester is, how they sound and how they act. Reusable across cases: the situation, order details and goals come from each test case at run time.</CardDescription></CardHeader>
          <CardContent className="grid gap-4">
            <div className="grid gap-2"><Label htmlFor="ps">Persona</Label><Textarea id="ps" rows={4} value={persona} onChange={(e) => setPersona(e.target.value)} placeholder="Name, age, background, personality. No situation or order details." /></div>
            <div className="grid gap-2"><Label htmlFor="tn">Tonality</Label><Textarea id="tn" rows={2} value={tonality} onChange={(e) => setTonality(e.target.value)} placeholder="Tone, emotion, pace, vocabulary, formality." /></div>
            <div className="grid gap-2"><Label htmlFor="bh">Behaviour</Label><Textarea id="bh" rows={4} value={behaviour} onChange={(e) => setBehaviour(e.target.value)} placeholder="How they speak, when they interrupt, what they never do." /></div>
            <div className="grid gap-3">
              <div className="flex justify-between"><Label>Patience</Label><span className="text-sm text-muted-foreground">{['very low', 'low', 'medium', 'high', 'very high'][patience[0] - 1]}</span></div>
              <Slider min={1} max={5} step={1} value={patience} onValueChange={setPatience} />
              <p className="text-xs text-muted-foreground">Added to the system prompt as a behaviour hint.</p>
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardHeader><CardTitle>Voice and model on {p.label}</CardTitle><CardDescription>Options come from the platform. The tester's own voice pipeline runs there, not here.</CardDescription></CardHeader>
          <CardContent className="grid gap-4 md:grid-cols-2">
            <div className="grid gap-2"><Label>Voice</Label>
              {live.loading ? <Button variant="outline" disabled className="justify-start font-normal"><Loader2 className="animate-spin" /> Loading voices from {p.label}…</Button>
                : live.items?.length ? <VoicePicker voices={live.items} value={voiceRef ?? voiceFor(p.id, voice)?.vapi} label={voice} onPick={(v) => { setVoice(voiceLabel(v)); setVoiceRef({ provider: v.provider, voiceId: v.voiceId, ...(v.model ? { model: v.model } : {}), name: v.name }); }} />
                : <Select value={voice} onValueChange={(v) => { setVoice(v); setVoiceRef(undefined); }}><SelectTrigger className="w-full"><SelectValue /></SelectTrigger><SelectContent>{voices.map((v) => <SelectItem key={v.label} value={v.label}>{v.label}</SelectItem>)}</SelectContent></Select>}
              <p className="text-xs text-muted-foreground">{live.loading ? 'Loading…' : live.items?.length ? `${live.items.length} voices, live from your ${p.label} account. ${(() => { const n = live.items.filter((v) => v.previewUrl).length; return n === live.items.length ? '▶ plays a sample.' : n ? `▶ samples for ${n} of ${live.items.length}; ${p.label} gives none for the rest.` : `${p.label} gives no samples for these.`; })()}` : live.error ? `Could not load voices (${live.error}); showing the built-in list.` : 'Built-in list for this platform.'}</p>
            </div>
            <div className="grid gap-2"><Label>Model</Label>
              {liveModels.loading ? <Button variant="outline" disabled className="justify-start font-normal"><Loader2 className="animate-spin" /> Loading models from {p.label}…</Button>
                : liveModels.items?.length ? <ModelPicker models={liveModels.items} value={modelRef ?? (() => { const m = modelFor(p.id, llm); return m && { provider: m.provider, model: m.model }; })()} label={llm} onPick={(m) => { setLlm(modelLabel(m)); setModelRef(m); }} />
                : <Select value={llm} onValueChange={(v) => { setLlm(v); setModelRef(undefined); }}><SelectTrigger className="w-full"><SelectValue /></SelectTrigger><SelectContent>{models.map((m) => <SelectItem key={m.label} value={m.label}>{m.label}</SelectItem>)}</SelectContent></Select>}
              <p className="text-xs text-muted-foreground">{liveModels.loading ? 'Loading…' : liveModels.items?.length ? `${liveModels.items.length} models ${p.label} accepts, live.` : liveModels.error ? `Could not load models (${liveModels.error}); showing the built-in list.` : `${p.label} has no model-list API; these are the models its documentation lists.`}</p>
            </div>
            <div className="grid gap-2 md:col-span-2"><Label htmlFor="fm">First line (optional)</Label><Input id="fm" value={firstLine} onChange={(e) => setFirstLine(e.target.value)} placeholder="Generic opener, e.g. “Hi, I need some help.” Empty: the target greets first" /></div>
          </CardContent>
        </Card>
      </div>
      <div className="grid content-start gap-4 xl:sticky xl:top-4">
        <Card>
          <CardHeader><CardTitle>Tools added automatically</CardTitle><CardDescription>Webhook tools pointing at our server. Every request carries the run id.</CardDescription></CardHeader>
          <CardContent className="grid gap-2">
            {['start_case(case_id)', 'end_case(case_id)'].map((tool) => (
              <div key={tool} className="flex items-center justify-between rounded-md border px-3 py-2"><code className="text-sm">{tool}</code><Lock className="size-3.5 text-muted-foreground" /></div>
            ))}
            <p className="text-xs text-muted-foreground">Webhook: <span className="font-mono">PUBLIC_URL/api/markers</span> (set in .env)</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="grid gap-3">
            <Button disabled={busy || !conn || !name.trim()} onClick={async () => {
              setBusy(true);
              const r = await saveTester({ id: agent?.id, connectionId: conn, name, persona, tonality, behaviour, voice, voiceRef, modelRef, model: llm, firstLine, patience: patience[0] });
              setBusy(false);
              if (!r.ok) { toast.error(r.error); return; }
              toast.success(agent ? 'Tester saved' : 'Tester created', { description: `Saved on ${p.label} and here.` });
              if (agent) router.refresh(); else router.push(`/agents/${r.data}`);
            }}>
              <Save /> {busy ? 'Saving…' : agent ? 'Save tester' : 'Create tester'}
            </Button>
            {agent && <div className="flex flex-wrap gap-2 text-xs text-muted-foreground"><Badge variant="outline">synced {agent.fetched}</Badge><span className="font-mono">{agent.remoteId}</span></div>}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
