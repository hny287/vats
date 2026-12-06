import { readFileSync } from 'node:fs';
import { experimental_transcribe as transcribe } from 'ai';
import { createAssemblyAI } from '@ai-sdk/assemblyai';
import { createAzure } from '@ai-sdk/azure';
import { createDeepgram } from '@ai-sdk/deepgram';
import { createElevenLabs } from '@ai-sdk/elevenlabs';
import { createFal } from '@ai-sdk/fal';
import { createGladia } from '@ai-sdk/gladia';
import { createGroq } from '@ai-sdk/groq';
import { createOpenAI } from '@ai-sdk/openai';
import { createRevai } from '@ai-sdk/revai';
import { db } from '@/lib/server/db';
import { unseal } from '@/lib/server/vault';

type Creds = Record<string, string>;
type Stt = { match: RegExp; model: (c: Creds, id: string) => Parameters<typeof transcribe>[0]['model']; defaultModel: string; options?: Parameters<typeof transcribe>[0]['providerOptions'] };

/**
 * Every transcription provider the AI SDK supports, matched by the provider name on Scorer models.
 * Local servers (faster-whisper, whisper.cpp) speak the OpenAI API, so they use the OpenAI entry with a base URL.
 * Adding one = one line here.
 */
const STT: Stt[] = [
  { match: /deepgram/i, model: (c, id) => createDeepgram({ apiKey: c.apiKey }).transcription(id), defaultModel: 'nova-3', options: { deepgram: { smartFormat: true, punctuate: true } } },
  { match: /assembly/i, model: (c, id) => createAssemblyAI({ apiKey: c.apiKey }).transcription(id as never), defaultModel: 'best' },
  { match: /eleven/i, model: (c, id) => createElevenLabs({ apiKey: c.apiKey }).transcription(id), defaultModel: 'scribe_v1' },
  { match: /groq/i, model: (c, id) => createGroq({ apiKey: c.apiKey }).transcription(id), defaultModel: 'whisper-large-v3-turbo' },
  { match: /gladia/i, model: (c) => createGladia({ apiKey: c.apiKey }).transcription(), defaultModel: 'default' },
  { match: /rev/i, model: (c, id) => createRevai({ apiKey: c.apiKey }).transcription(id as never), defaultModel: 'machine' },
  { match: /\bfal\b/i, model: (c, id) => createFal({ apiKey: c.apiKey }).transcription(id), defaultModel: 'whisper' },
  { match: /azure/i, model: (c, id) => createAzure({ apiKey: c.apiKey, baseURL: `${(c.baseURL || '').replace(/\/+$/, '').replace(/\/openai$/, '')}/openai`, useDeploymentBasedUrls: true, apiVersion: c.apiVersion || '2025-03-01-preview' }).transcription(id), defaultModel: 'whisper' },
  { match: /openai|whisper|compatible|local/i, model: (c, id) => createOpenAI({ apiKey: c.apiKey || 'none', ...(c.baseURL ? { baseURL: c.baseURL } : {}) }).transcription(id), defaultModel: 'gpt-4o-transcribe', options: { openai: { timestampGranularities: ['segment'] } } },
];
export const sttFor = (provider: string) => STT.find((x) => x.match.test(provider));

export type SttLine = { text: string; start: number; end: number };

/**
 * Our own listener: transcribes one side's recording with the sheet's STT model and returns timed segments.
 * Any provider in the STT table below.
 */
export async function transcribeTrack(sttModelId: string | null, wavPath: string, evenIfDisabled = false): Promise<{ lines: SttLine[]; model: string } | { error: string }> {
  const m = sttModelId
    ? await db.selectFrom('model_configs').selectAll().where('id', '=', sttModelId).$if(!evenIfDisabled, (q) => q.where('enabled', '=', true)).executeTakeFirst()
    : await db.selectFrom('model_configs').selectAll().where('kind', '=', 'stt').where('enabled', '=', true).orderBy('priority', 'desc').executeTakeFirst();
  if (!m) return { error: 'No STT model is configured.' };
  const c = Object.fromEntries(Object.entries((m.credentials ?? {}) as Record<string, string>).map(([k, v]) => [k, unseal(v) ?? '']));
  if (!c.apiKey && !c.baseURL) return { error: `${m.name} has no key or base URL.` };
  const stt = sttFor(m.provider);
  if (!stt) return { error: `${m.provider} transcription is not supported. Use one of: OpenAI, Deepgram, AssemblyAI, ElevenLabs, Groq, Gladia, Rev.ai, Fal, Azure OpenAI, or an OpenAI-compatible server.` };
  try {
    const id = m.model || stt.defaultModel;
    // Providers return timed segments (Deepgram: one per word); attachText matches them to that side's turns.
    const r = await transcribe({ model: stt.model(c, id), audio: readFileSync(wavPath), ...(stt.options ? { providerOptions: stt.options } : {}) });
    const lines = (r.segments ?? []).map((s) => ({ text: s.text.trim(), start: s.startSecond * 1000, end: s.endSecond * 1000 })).filter((s) => s.text);
    return { lines: lines.length ? lines : [{ text: r.text, start: 0, end: (r.durationInSeconds ?? 0) * 1000 }], model: `${m.provider} · ${m.model}` };
  } catch (e) {
    return { error: (e as Error).message.slice(0, 300) };
  }
}
