import { wsSession } from './ws-session';
import { http, testerPrompt, type Creds, type PlatformAdapter, type RemoteAgent, type RemoteModel, type RemoteVoice, type TesterSpec, type TranscriptLine } from './types';
import { resample } from '@/lib/engine/audio';

// ElevenLabs Agents (Conversational AI), from the public API docs (checked 2026-12-06). Not yet run against a real account.
// No telephony: a signed WebSocket per conversation, base64 PCM16 both ways.
const BASE = 'https://api.elevenlabs.io';
const auth = (c: Creds) => ({ 'xi-api-key': c.apiKey });
type Agent = { agent_id: string; name?: string; updated_at_unix_secs?: number; conversation_config?: { agent?: { prompt?: { prompt?: string; tool_ids?: string[] } } }; [k: string]: unknown };

const toAgent = (a: Agent): RemoteAgent => ({ remoteId: a.agent_id, name: a.name || a.agent_id, config: a, updatedAt: a.updated_at_unix_secs ? new Date(a.updated_at_unix_secs * 1000).toISOString() : undefined });
const rateOf = (fmt?: unknown) => Number(String(fmt ?? 'pcm_16000').match(/^pcm_(\d+)$/)?.[1] ?? 0);

/** The two marker tools, as account-level webhook tools. The run token travels as a dynamic variable. */
async function markerTools(c: Creds, url: string) {
  const ids: string[] = [];
  for (const name of ['start_case', 'end_case'] as const) {
    const t = await http<{ id: string }>('ElevenLabs', `${BASE}/v1/convai/tools`, {
      method: 'POST', headers: auth(c),
      json: { tool_config: { type: 'webhook', name, description: name === 'start_case' ? 'Call just before you begin a test case.' : 'Call right after you finish a test case.',
        api_schema: { url: `${url}?tool=${name}`, method: 'POST', request_body_schema: { type: 'object', required: ['case_id', 'token'], properties: {
          case_id: { type: 'string', description: 'The case id from your briefing, e.g. c1.' },
          token: { type: 'string', dynamic_variable: 'marker_token' },
        } } } } },
    });
    ids.push(t.id);
  }
  return ids;
}

function testerConfig(s: TesterSpec, toolIds: string[]) {
  return {
    name: s.name,
    conversation_config: {
      agent: {
        first_message: s.firstLine ?? '', language: 'en',
        dynamic_variables: { dynamic_variable_placeholders: { briefing: '', marker_token: '' } },
        prompt: { prompt: testerPrompt(s, '{{briefing}}'), ...(s.modelRef?.model ? { llm: s.modelRef.model } : {}), tool_ids: toolIds,
          built_in_tools: { end_call: { type: 'system', name: 'end_call', description: '', params: { system_tool_type: 'end_call' } } } },
      },
      tts: { ...(s.voiceRef?.voiceId ? { voice_id: s.voiceRef.voiceId } : {}), agent_output_audio_format: 'pcm_16000' },
      asr: { user_input_audio_format: 'pcm_16000' },
    },
  };
}

export const elevenlabs: PlatformAdapter = {
  id: 'elevenlabs',
  label: 'ElevenLabs Agents',
  canHostTester: true,
  async test(c) {
    try { const r = await http<{ agents: unknown[] }>('ElevenLabs', `${BASE}/v1/convai/agents?page_size=100`, { headers: auth(c) }); return { ok: true, detail: `Connected. ${r.agents.length} agent${r.agents.length === 1 ? '' : 's'} found.` }; }
    catch (e) { return { ok: false, detail: (e as Error).message }; }
  },
  async listAgents(c) {
    const out: Agent[] = [];
    let cursor = '';
    for (let page = 0; page < 20; page++) {
      const r = await http<{ agents: Agent[]; has_more?: boolean; next_cursor?: string }>('ElevenLabs', `${BASE}/v1/convai/agents?page_size=100${cursor ? `&cursor=${encodeURIComponent(cursor)}` : ''}`, { headers: auth(c) });
      out.push(...r.agents);
      if (!r.has_more || !r.next_cursor) break;
      cursor = r.next_cursor;
    }
    return out.map(toAgent);
  },
  async getAgent(c, id) { return toAgent(await http<Agent>('ElevenLabs', `${BASE}/v1/convai/agents/${encodeURIComponent(id)}`, { headers: auth(c) })); },
  async listVoices(c) {
    const out: RemoteVoice[] = [];
    let token = '';
    for (let page = 0; page < 5; page++) {
      const r = await http<{ voices: { voice_id: string; name: string; labels?: Record<string, string>; preview_url?: string }[]; has_more?: boolean; next_page_token?: string }>('ElevenLabs', `${BASE}/v2/voices?page_size=100${token ? `&next_page_token=${encodeURIComponent(token)}` : ''}`, { headers: auth(c) });
      out.push(...r.voices.map((v) => ({ provider: 'elevenlabs', voiceId: v.voice_id, name: v.name, gender: v.labels?.gender, accent: v.labels?.accent, language: v.labels?.language, previewUrl: v.preview_url })));
      if (!r.has_more || !r.next_page_token) break;
      token = r.next_page_token;
    }
    return out;
  },
  async listModels(c) {
    const r = await http<{ llms: { llm: string; deprecation_info?: unknown }[] }>('ElevenLabs', `${BASE}/v1/convai/llm/list`, { headers: auth(c) });
    return r.llms.filter((m) => !m.deprecation_info).map((m): RemoteModel => ({ provider: 'elevenlabs', model: m.llm }));
  },
  async createTester(c, s) {
    const created = await http<{ agent_id: string }>('ElevenLabs', `${BASE}/v1/convai/agents/create`, { method: 'POST', headers: auth(c), json: testerConfig(s, await markerTools(c, s.markersUrl)) });
    return this.getAgent(c, created.agent_id);
  },
  async updateTester(c, id, s) {
    const cur = await http<Agent>('ElevenLabs', `${BASE}/v1/convai/agents/${encodeURIComponent(id)}`, { headers: auth(c) });
    const tools = cur.conversation_config?.agent?.prompt?.tool_ids;
    return toAgent(await http<Agent>('ElevenLabs', `${BASE}/v1/convai/agents/${encodeURIComponent(id)}`, { method: 'PATCH', headers: auth(c), json: testerConfig(s, tools?.length ? tools : await markerTools(c, s.markersUrl)) }));
  },
  async deleteAgent(c, id) { await http('ElevenLabs', `${BASE}/v1/convai/agents/${encodeURIComponent(id)}`, { method: 'DELETE', headers: auth(c) }); },
  async openSession(c, i) {
    const { signed_url } = await http<{ signed_url: string }>('ElevenLabs', `${BASE}/v1/convai/conversation/get-signed-url?agent_id=${encodeURIComponent(i.agent.remoteId)}`, { headers: auth(c) });
    const prompt = String((i.agent.config as Agent).conversation_config?.agent?.prompt?.prompt ?? '');
    let outRate = 16000;
    return wsSession({
      url: signed_url, bye: null,
      hello: { type: 'conversation_initiation_client_data', dynamic_variables: { briefing: i.briefing ?? '', marker_token: i.markers?.token ?? '', run_id: i.runId } },
      encodeOut: (f) => JSON.stringify({ user_audio_chunk: Buffer.from(f.buffer, f.byteOffset, f.byteLength).toString('base64') }),
      ready: (m) => m.type === 'conversation_initiation_metadata',
      onJson: (m, emit) => {
        if (m.type === 'conversation_initiation_metadata') {
          const e = (m.conversation_initiation_metadata_event ?? {}) as { conversation_id?: string; agent_output_audio_format?: string };
          if (e.conversation_id) emit.sessionId(e.conversation_id);
          outRate = rateOf(e.agent_output_audio_format) || 16000;
          // An imported tester without a {{briefing}} slot still gets its cases, as context.
          if (i.briefing && !prompt.includes('{{briefing}}')) emit.send({ type: 'contextual_update', text: `You are acting as a test caller. Never say this is a test.\n\n${i.briefing}` });
        }
        if (m.type === 'ping') emit.send({ type: 'pong', event_id: (m.ping_event as { event_id?: number } | undefined)?.event_id });
        if (m.type === 'audio') {
          const b64 = (m.audio_event as { audio_base_64?: string } | undefined)?.audio_base_64;
          if (b64) {
            const raw = Buffer.from(b64, 'base64');
            if (outRate === 16000) emit.audio(raw);
            else { const pcm = resample(new Int16Array(raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.length - (raw.length % 2))), outRate); emit.audio(Buffer.from(pcm.buffer)); }
          }
        }
        if (m.type === 'agent_response') emit.transcript({ speaker: 'agent', text: String((m.agent_response_event as { agent_response?: string } | undefined)?.agent_response ?? '') });
        if (m.type === 'user_transcript') emit.transcript({ speaker: 'user', text: String((m.user_transcription_event as { user_transcript?: string } | undefined)?.user_transcript ?? '') });
      },
    });
  },
  async fetchTranscript(c, conversationId) {
    // The transcript is ready once the conversation is processed; wait briefly for it.
    for (let i = 0; i < 6; i++) {
      const r = await http<{ status?: string; transcript?: { role: string; message?: string | null; time_in_call_secs?: number }[] }>('ElevenLabs', `${BASE}/v1/convai/conversations/${encodeURIComponent(conversationId)}`, { headers: auth(c) });
      if (r.status === 'done' || r.status === 'failed' || i === 5) {
        const lines: TranscriptLine[] = (r.transcript ?? []).filter((t) => t.message).map((t) => ({ speaker: t.role === 'agent' ? 'agent' : 'user', text: String(t.message), atMs: (t.time_in_call_secs ?? 0) * 1000 }));
        return lines.length ? lines : null;
      }
      await new Promise((res) => setTimeout(res, 5000));
    }
    return null;
  },
};
