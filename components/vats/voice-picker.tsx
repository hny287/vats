'use client';

import { useEffect, useRef, useState } from 'react';
import { Check, ChevronsUpDown, Play, Square } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from '@/components/ui/command';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import type { RemoteModel, RemoteVoice } from '@/lib/adapters/platform/types';
import { listModels, listVoices } from '@/lib/server/actions';
import { cn } from '@/lib/utils';

const PROVIDER: Record<string, string> = {
  vapi: 'Vapi', '11labs': 'ElevenLabs', cartesia: 'Cartesia', deepgram: 'Deepgram', openai: 'OpenAI', azure: 'Azure', 'rime-ai': 'Rime',
  anthropic: 'Anthropic', azuretts: 'Azure', polly: 'Amazon Polly', sarvam: 'Sarvam', smallest: 'Smallest', rime: 'Rime', gemini: 'Gemini', telnyx: 'Telnyx', retell: 'Retell', elevenlabs: 'ElevenLabs', 'anthropic-bedrock': 'Anthropic (Bedrock)', google: 'Google', groq: 'Groq', xai: 'xAI', 'deep-seek': 'DeepSeek', cerebras: 'Cerebras', 'inflection-ai': 'Inflection', minimax: 'MiniMax', phonic: 'Phonic',
};
const prov = (p: string) => PROVIDER[p] ?? p;
export const voiceLabel = (v: RemoteVoice) => `${prov(v.provider)} · ${v.name}`;
export const modelLabel = (m: RemoteModel) => `${prov(m.provider)} · ${m.model}`;

/** Live list from the platform: null when it has no catalogue, so the caller shows its built-in list. */
function useRemote<T>(connectionId: string, load: (id: string) => Promise<{ ok: true; data?: T[] | null } | { ok: false; error: string }>) {
  const [state, setState] = useState<{ id: string; items: T[] | null; error?: string } | null>(null);
  useEffect(() => {
    if (!connectionId) return;
    let live = true;
    setState(null);
    load(connectionId).then((r) => { if (live) setState(r.ok ? { id: connectionId, items: r.data ?? null } : { id: connectionId, items: null, error: r.error }); });
    return () => { live = false; };
  }, [connectionId, load]);
  return { loading: !!connectionId && state?.id !== connectionId, items: state?.items ?? null, error: state?.error };
}
export const useVoices = (id: string) => useRemote<RemoteVoice>(id, listVoices);
export const useModels = (id: string) => useRemote<RemoteModel>(id, listModels);

type Item = { group: string; key: string; title: string; sub?: string; search: string; preview?: string; /** Show "no sample" when the platform gave none (voices only). */ noSample?: boolean };

function Picker({ items, selected, label, placeholder, onPick }: { items: Item[]; selected?: string; label: string; placeholder: string; onPick: (key: string) => void }) {
  const [open, setOpen] = useState(false), [playing, setPlaying] = useState('');
  const audio = useRef<HTMLAudioElement | null>(null);
  const play = (it: Item) => {
    audio.current?.pause();
    if (playing === it.key || !it.preview) { setPlaying(''); return; }
    audio.current = new Audio(it.preview); audio.current.onended = () => setPlaying('');
    void audio.current.play().catch(() => setPlaying('')); setPlaying(it.key);
  };
  useEffect(() => () => audio.current?.pause(), []);
  const groups = Object.entries(items.reduce<Record<string, Item[]>>((g, it) => ((g[it.group] ??= []).push(it), g), {}));
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button variant="outline" role="combobox" aria-expanded={open} className="w-full justify-between font-normal"><span className="truncate">{label}</span><ChevronsUpDown className="opacity-50" /></Button>
      </PopoverTrigger>
      <PopoverContent className="w-[min(420px,90vw)] p-0" align="start">
        <Command>
          <CommandInput placeholder={placeholder} />
          <CommandList className="max-h-80">
            <CommandEmpty>Nothing matches.</CommandEmpty>
            {groups.map(([g, its]) => (
              <CommandGroup key={g} heading={`${g} · ${its.length}`}>
                {its.map((it) => (
                  <CommandItem key={it.key} value={it.search} onSelect={() => { onPick(it.key); setOpen(false); }}>
                    <Check className={cn('size-4', selected === it.key ? 'opacity-100' : 'opacity-0')} />
                    <span className="grid min-w-0 flex-1"><span className="truncate">{it.title}</span>{it.sub && <span className="truncate text-xs text-muted-foreground">{it.sub}</span>}</span>
                    {it.preview ? <Button type="button" size="icon" variant="ghost" className="size-7" aria-label={`Preview ${it.title}`} onClick={(e) => { e.stopPropagation(); play(it); }} onPointerDown={(e) => e.stopPropagation()}>{playing === it.key ? <Square /> : <Play />}</Button> : it.noSample ? <span className="shrink-0 text-xs text-muted-foreground">no sample</span> : null}
                  </CommandItem>
                ))}
              </CommandGroup>
            ))}
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  );
}

const vkey = (v: { provider: string; voiceId: string }) => `${v.provider}:${v.voiceId}`;
export function VoicePicker({ voices, value, label, onPick }: { voices: RemoteVoice[]; value?: { provider: string; voiceId: string }; label?: string; onPick: (v: RemoteVoice) => void }) {
  const cur = value && voices.find((v) => vkey(v) === vkey(value));
  return <Picker items={voices.map((v) => ({ group: prov(v.provider), key: vkey(v), title: v.name, sub: [v.gender, v.accent, v.language].filter(Boolean).join(' · ') || v.voiceId, search: `${voiceLabel(v)} ${v.gender ?? ''} ${v.accent ?? ''} ${v.language ?? ''} ${v.voiceId}`, preview: v.previewUrl, noSample: !v.previewUrl }))}
    selected={value && vkey(value)} label={cur ? voiceLabel(cur) : label || 'Pick a voice'} placeholder={`Search ${voices.length} voices: name, accent, gender, language…`} onPick={(k) => onPick(voices.find((v) => vkey(v) === k)!)} />;
}

const mkey = (m: RemoteModel) => `${m.provider}:${m.model}`;
export function ModelPicker({ models, value, label, onPick }: { models: RemoteModel[]; value?: RemoteModel; label?: string; onPick: (m: RemoteModel) => void }) {
  return <Picker items={models.map((m) => ({ group: prov(m.provider), key: mkey(m), title: m.model, search: modelLabel(m) }))}
    selected={value && mkey(value)} label={value ? modelLabel(value) : label || 'Pick a model'} placeholder={`Search ${models.length} models…`} onPick={(k) => onPick(models.find((m) => mkey(m) === k)!)} />;
}
