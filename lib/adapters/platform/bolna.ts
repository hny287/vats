import { wsSession } from './ws-session';
import { resample } from '@/lib/engine/audio';
import { http, type Creds, type PlatformAdapter, type RemoteAgent, type RemoteVoice, type TesterSpec, testerPrompt } from './types';
import { modelFor } from '@/lib/tester-options';

// Written from Bolna's public docs; NOT yet run against a real account (no key on this server).
// Least certain part: the hosted session route. Bolna's open-source server exposes a WebSocket at /chat/v1/{agent_id}
// carrying base64 audio in JSON. The connection's `wsBase` field lets you point at the right host; verify on first real key.
const BASE = 'https://api.bolna.ai';
const auth = (c: Creds) => ({ authorization: `Bearer ${c.apiKey}` });
type BolnaAgent = { agent_id?: string; id?: string; agent_name?: string; updated_at?: string; [k: string]: unknown };
const toAgent = (a: BolnaAgent): RemoteAgent => ({ remoteId: String(a.agent_id ?? a.id), name: a.agent_name || String(a.agent_id ?? a.id), config: a, updatedAt: a.updated_at });

// Speech providers that need a language in their config (Bolna's create-agent docs); ElevenLabs, Deepgram and OpenAI don't.
const NEEDS_LANGUAGE = new Set(['cartesia', 'sarvam', 'smallest', 'rime', 'azuretts', 'gemini', 'soniox', 'navana', 'polly']);

function testerBody(s: TesterSpec) {
  const m = s.modelRef ?? modelFor('bolna', s.model);
  const v = s.voiceRef;
  if (!v) throw new Error('Pick a voice from the list loaded from your Bolna account.');
  return {
    agent_config: {
      agent_name: s.name, agent_welcome_message: s.firstLine ?? '',
      tasks: [{
        task_type: 'conversation',
        toolchain: { execution: 'parallel', pipelines: [['transcriber', 'llm', 'synthesizer']] },
        tools_config: {
          // GPT-5 models only accept temperature 1 on Bolna.
          llm_agent: { agent_type: 'simple_llm_agent', agent_flow_type: 'streaming', llm_config: { provider: m?.provider ?? 'openai', model: m?.model ?? 'gpt-4.1-mini', ...(/^gpt-5/.test(m?.model ?? '') ? { temperature: 1 } : {}) } },
          synthesizer: { provider: v.provider, stream: true, provider_config: { voice_id: v.voiceId, ...(v.name ? { voice: v.name } : {}), ...(v.model ? { model: v.model } : {}), ...(NEEDS_LANGUAGE.has(v.provider) ? { language: 'en' } : {}) } },
          transcriber: { provider: 'deepgram', model: 'nova-3', language: 'en', stream: true, encoding: 'linear16', sampling_rate: 16000, endpointing: 250 },
          // No telephony: Bolna's web-calling transport (docs: "freeswitch is web calling", linear16).
          input: { provider: 'freeswitch', format: 'linear16' },
          output: { provider: 'freeswitch', format: 'linear16' },
        },
      }],
    },
    agent_prompts: { task_1: { system_prompt: testerPrompt(s, '{briefing}') } },
  };
}

export const bolna: PlatformAdapter = {
  id: 'bolna',
  label: 'Bolna',
  canHostTester: true,
  async test(c) {
    try { const a = await http<BolnaAgent[]>('Bolna', `${BASE}/v2/agent/all`, { headers: auth(c) }); return { ok: true, detail: `Connected. ${a.length} agent${a.length === 1 ? '' : 's'} found.` }; }
    catch (e) { return { ok: false, detail: (e as Error).message }; }
  },
  async listVoices(c) {
    // Two steps (Bolna voice-config API): providers with their TTS models, then each provider's voices for one model.
    // ponytail: only each provider's default (or first supported) model, to keep it to one call per provider; voices of
    // other models of the same provider are not listed.
    const p = await http<{ providers: { id: string; slug: string; is_supported?: boolean; models: { id: string; model_id: string; is_supported?: boolean; default?: boolean }[] }[] }>('Bolna', `${BASE}/api/v1/voice-config/tts?language=en`, { headers: auth(c) });
    const lists = await Promise.all(p.providers.filter((x) => x.is_supported !== false).map(async (prov) => {
      const model = prov.models.find((x) => x.default && x.is_supported !== false) ?? prov.models.find((x) => x.is_supported !== false);
      if (!model) return [];
      const r = await http<{ items: { voice_id: string; name: string; gender?: string | null; accent?: string | null; preview_url?: string | null }[] }>('Bolna', `${BASE}/api/v1/voice-config/tts/voices?provider_id=${encodeURIComponent(prov.id)}&model_id=${encodeURIComponent(model.id)}&language=en&page_size=100`, { headers: auth(c) }).catch(() => ({ items: [] }));
      return r.items.map((v): RemoteVoice => ({ provider: prov.slug, voiceId: v.voice_id, name: v.name, gender: v.gender ?? undefined, accent: v.accent ?? undefined, language: 'en', previewUrl: v.preview_url ?? undefined, model: model.model_id }));
    }));
    return lists.flat();
  },
  async listAgents(c) { return (await http<BolnaAgent[]>('Bolna', `${BASE}/v2/agent/all`, { headers: auth(c) })).map(toAgent); },
  async getAgent(c, id) { return toAgent(await http<BolnaAgent>('Bolna', `${BASE}/v2/agent/${encodeURIComponent(id)}`, { headers: auth(c) })); },
  async createTester(c, s) { const r = await http<BolnaAgent>('Bolna', `${BASE}/v2/agent`, { method: 'POST', headers: auth(c), json: testerBody(s) }); return toAgent({ ...r, agent_name: s.name }); },
  async updateTester(c, id, s) { await http('Bolna', `${BASE}/v2/agent/${encodeURIComponent(id)}`, { method: 'PUT', headers: auth(c), json: testerBody(s) }); return this.getAgent(c, id); },
  /**
   * Voice: Bolna's web-call WebSocket (/web-call/v1/{agent}). Not /chat/v1, which is text only: it answered our first
   * run with its greeting as text and dropped our audio. Protocol (from Bolna's open-source server and web-call library):
   *  1. send { type: 'init', meta_data: { context_data } }, wait for { type: 'ack' };
   *  2. our audio: { type: 'audio', data: base64 PCM16 16 kHz };
   *  3. its audio: { type: 'audio', data: base64 }, raw PCM16 24 kHz in the open-source server (or a WAV, handled too);
   *  4. { type: 'mark', name } around each chunk: echo it back once that audio has played, or Bolna thinks it is still talking;
   *  5. { type: 'clear' } = the caller interrupted; the call ends when Bolna closes the socket.
   * Web calls use Bolna's default input/output whatever telephony the agent is set to (Plivo, Twilio, …).
   */
  async fetchTranscript(c, id) {
    const e = await findExecution(c, id);
    if (!e?.transcript) return null;
    // "assistant: …" / "user: …" lines, no timings (placed on the speaker's turns in order by the caller).
    return String(e.transcript).split('\n').map((l) => l.match(/^(assistant|user):\s*(.*)$/i)).filter((m): m is RegExpMatchArray => !!m && !!m[2].trim())
      .map((m) => ({ speaker: m[1].toLowerCase() === 'assistant' ? 'agent' as const : 'user' as const, text: m[2].trim() }));
  },
  async callCost(c, id) {
    const e = await findExecution(c, id);
    // total_cost is in cents; final only once the execution is completed.
    return e && e.status === 'completed' && typeof e.total_cost === 'number' ? e.total_cost / 100 : null;
  },
  async openSession(c, i) {
    const wsBase = (c.wsBase || 'wss://api.bolna.ai').replace(/\/$/, '');
    let playedUntil = 0, logged = false;
    // Bolna's web call returns no id; the execution is found afterwards by agent and start time (see findExecution).
    const pending = `pending:${i.agent.remoteId}:${new Date().toISOString()}`;
    return wsSession({ remoteSessionId: pending,
      url: `${wsBase}/web-call/v1/${encodeURIComponent(i.agent.remoteId)}?${new URLSearchParams({ auth_token: c.apiKey ?? '', user_agent: 'web-call', enforce_streaming: 'true' })}`,
      headers: auth(c), bye: null,
      hello: { type: 'init', meta_data: { context_data: { ...(i.briefing ? { briefing: i.briefing } : {}), run_id: i.runId } } },
      ready: (m) => m.type === 'ack',
      encodeOut: (f) => JSON.stringify({ type: 'audio', data: Buffer.from(f.buffer, f.byteOffset, f.byteLength).toString('base64') }),
      onJson: (m, emit) => {
        if (m.type === 'audio' && typeof m.data === 'string') {
          const { pcm, rate, wav } = decodeAudio(Buffer.from(m.data, 'base64'));
          if (!logged) { logged = true; console.log(`[bolna] web-call audio: ${wav ? 'WAV' : 'raw PCM16'} at ${rate} Hz`); }
          const out = resample(pcm, rate);
          emit.audio(Buffer.from(out.buffer, out.byteOffset, out.byteLength));
          // When this chunk will have finished playing in the room (audio is played in real time).
          playedUntil = Math.max(playedUntil, Date.now()) + (out.length / 16000) * 1000;
        }
        if (m.type === 'mark' && typeof m.name === 'string') { const name = m.name; setTimeout(() => emit.send({ type: 'mark', name }), Math.max(0, playedUntil - Date.now())); }
        if (m.type === 'text' && typeof m.data === 'string' && !/^<(beginning|end)_of_stream>$/.test(m.data)) emit.transcript({ speaker: 'agent', text: m.data });
        if (m.type === 'close' || m.type === 'end') emit.end('agent ended');
      },
    });
  },
};

/** Bolna's audio chunk: a WAV (read its rate and data) or raw PCM16 at 24 kHz (Bolna's web-call TTS rate). */
export function decodeAudio(b: Buffer): { pcm: Int16Array; rate: number; wav: boolean } {
  if (b.length > 44 && b.toString('ascii', 0, 4) === 'RIFF') {
    let off = 12, rate = 24000;
    while (off + 8 <= b.length) {
      const id = b.toString('ascii', off, off + 4), size = b.readUInt32LE(off + 4);
      if (id === 'fmt ') rate = b.readUInt32LE(off + 12);
      if (id === 'data') { const d = b.subarray(off + 8, Math.min(b.length, off + 8 + size)); return { pcm: new Int16Array(d.buffer.slice(d.byteOffset, d.byteOffset + (d.length - (d.length % 2)))), rate, wav: true }; }
      off += 8 + size + (size % 2);
    }
  }
  return { pcm: new Int16Array(b.buffer.slice(b.byteOffset, b.byteOffset + (b.length - (b.length % 2)))), rate: 24000, wav: false };
}

type Execution = { id: string; created_at: string; status?: string; total_cost?: number; transcript?: string; telephony_data?: { provider?: string } };
/**
 * The Bolna execution behind a web call: "pending:<agent>:<start ISO>" is resolved to the agent's web-call execution
 * that started closest to (and within 2 minutes of) that time. A real execution id is fetched directly.
 */
async function findExecution(c: Creds, id: string): Promise<Execution | null> {
  if (!id.startsWith('pending:')) return http<Execution>('Bolna', `${BASE}/executions/${encodeURIComponent(id)}`, { headers: auth(c) }).catch(() => null);
  const [, agent, startIso] = id.match(/^pending:([^:]+):(.+)$/) ?? [];
  if (!agent || !startIso) return null;
  const at = Date.parse(startIso);
  const q = new URLSearchParams({ from: new Date(at - 120_000).toISOString(), to: new Date(at + 3_600_000).toISOString() });
  const r = await http<{ data?: Execution[]; executions?: Execution[] } | Execution[]>('Bolna', `${BASE}/v2/agent/${encodeURIComponent(agent)}/executions?${q}`, { headers: auth(c) }).catch(() => null);
  const list = (Array.isArray(r) ? r : r?.data ?? r?.executions ?? []).filter((e) => (e.telephony_data?.provider ?? 'web-call') === 'web-call');
  const best = list.map((e) => ({ e, d: Math.abs(Date.parse(e.created_at) - at) })).filter((x) => x.d < 120_000).sort((a, b) => a.d - b.d)[0];
  return best?.e ?? null;
}
