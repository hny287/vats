import { wsSession } from './ws-session';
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
  async openSession(c, i) {
    const wsBase = (c.wsBase || 'wss://api.bolna.ai').replace(/\/$/, '');
    return wsSession({
      url: `${wsBase}/chat/v1/${encodeURIComponent(i.agent.remoteId)}`, headers: auth(c),
      hello: i.briefing ? { type: 'context', data: { briefing: i.briefing, run_id: i.runId } } : undefined,
      encodeOut: (f) => JSON.stringify({ type: 'audio', data: Buffer.from(f.buffer, f.byteOffset, f.byteLength).toString('base64') }),
      onJson: (m, emit) => {
        if (m.type === 'audio' && typeof m.data === 'string') emit.audio(Buffer.from(m.data, 'base64'));
        if (m.type === 'text' && typeof m.data === 'string') emit.transcript({ speaker: 'agent', text: m.data });
        if (m.type === 'close' || m.type === 'end') emit.end('agent ended');
      },
    });
  },
};
