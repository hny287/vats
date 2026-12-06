import { wsSession } from './ws-session';
import { http, testerPrompt, type Creds, type PlatformAdapter, type RemoteAgent, type RemoteModel, type RemoteVoice, type TesterSpec, type TranscriptLine } from './types';
import { resample } from '@/lib/engine/audio';

// Telnyx AI Assistants, from the public API docs (checked 2026-12-06). Not yet run against a real account.
// No telephony: the assistant conversation WebSocket (no phone number, no SIP), base64 PCM16 both ways.
const BASE = 'https://api.telnyx.com/v2';
const auth = (c: Creds) => ({ authorization: `Bearer ${c.apiKey}` });
type Assistant = { id: string; name?: string; instructions?: string; updated_at?: string; [k: string]: unknown };
const toAgent = (a: Assistant): RemoteAgent => ({ remoteId: a.id, name: a.name || a.id, config: a, updatedAt: a.updated_at });

/** The marker tools as inline webhook tools; the run token is a dynamic variable in the URL. */
const markerTools = (url: string) => (['start_case', 'end_case'] as const).map((name) => ({
  type: 'webhook',
  webhook: {
    name, method: 'POST', url: `${url}?tool=${name}&token={{marker_token}}`,
    description: name === 'start_case' ? 'Call just before you begin a test case.' : 'Call right after you finish a test case.',
    body_parameters: { type: 'object', required: ['case_id'], properties: { case_id: { type: 'string', description: 'The case id from your briefing, e.g. c1.' } } },
  },
}));

const testerBody = (s: TesterSpec) => ({
  name: s.name,
  instructions: testerPrompt(s, '{{briefing}}'),
  greeting: s.firstLine ?? '',
  ...(s.modelRef?.model ? { model: s.modelRef.model } : {}),
  ...(s.voiceRef?.voiceId ? { voice_settings: { voice: s.voiceRef.voiceId } } : {}),
  dynamic_variables: { briefing: '', marker_token: '' },
  tools: markerTools(s.markersUrl),
});

export const telnyx: PlatformAdapter = {
  id: 'telnyx',
  label: 'Telnyx',
  canHostTester: true,
  async test(c) {
    try { const r = await http<{ data: unknown[] }>('Telnyx', `${BASE}/ai/assistants`, { headers: auth(c) }); return { ok: true, detail: `Connected. ${r.data.length} assistant${r.data.length === 1 ? '' : 's'} found.` }; }
    catch (e) { return { ok: false, detail: (e as Error).message }; }
  },
  async listAgents(c) { return (await http<{ data: Assistant[] }>('Telnyx', `${BASE}/ai/assistants`, { headers: auth(c) })).data.map(toAgent); },
  async getAgent(c, id) {
    const r = await http<{ data?: Assistant } & Assistant>('Telnyx', `${BASE}/ai/assistants/${encodeURIComponent(id)}`, { headers: auth(c) });
    return toAgent(r.data ?? r);
  },
  async listVoices(c) {
    const r = await http<{ voices?: { id?: string; voice_id?: string; name?: string; gender?: string; language?: string; accent?: string }[]; data?: unknown[] }>('Telnyx', `${BASE}/text-to-speech/voices?provider=telnyx`, { headers: auth(c) });
    const list = (r.voices ?? r.data ?? []) as { id?: string; voice_id?: string; name?: string; gender?: string; language?: string; accent?: string }[];
    return list.filter((v) => v.id || v.voice_id).map((v): RemoteVoice => ({ provider: 'telnyx', voiceId: String(v.voice_id ?? v.id), name: v.name ?? String(v.voice_id ?? v.id), gender: v.gender, language: v.language, accent: v.accent }));
  },
  async listModels(c) {
    const r = await http<{ data: { id: string }[] }>('Telnyx', `${BASE}/ai/openai/models`, { headers: auth(c) });
    return r.data.map((m): RemoteModel => ({ provider: 'telnyx', model: m.id }));
  },
  async createTester(c, s) {
    const r = await http<{ data?: Assistant } & Assistant>('Telnyx', `${BASE}/ai/assistants`, { method: 'POST', headers: auth(c), json: testerBody(s) });
    return toAgent(r.data ?? r);
  },
  async updateTester(c, id, s) {
    // Telnyx updates with POST, not PATCH; omitted fields stay as they are.
    const r = await http<{ data?: Assistant } & Assistant>('Telnyx', `${BASE}/ai/assistants/${encodeURIComponent(id)}`, { method: 'POST', headers: auth(c), json: testerBody(s) });
    return toAgent(r.data ?? r);
  },
  async deleteAgent(c, id) { await http('Telnyx', `${BASE}/ai/assistants/${encodeURIComponent(id)}`, { method: 'DELETE', headers: auth(c) }); },
  async openSession(c, i) {
    const instructions = String((i.agent.config as Assistant).instructions ?? '');
    // An imported tester without a {{briefing}} slot gets its cases appended to its own instructions for this session.
    const briefing = i.briefing && !instructions.includes('{{briefing}}') ? `${instructions}\n\nYou are acting as a test caller. Never say this is a test.\n\n${i.briefing}` : i.briefing;
    let outRate = 24000;
    return wsSession({
      url: `wss://api.telnyx.com/v2/ai/assistants/${encodeURIComponent(i.agent.remoteId)}/conversation?input_sample_rate=16000`,
      headers: auth(c), bye: null,
      // Must be the first frame: per-session variables.
      hello: { type: 'session.update', session: { assistant: { dynamic_variables: { briefing: i.briefing ?? '', marker_token: i.markers?.token ?? '', run_id: i.runId },
        ...(briefing !== i.briefing ? { instructions: briefing } : {}) } } },
      encodeOut: (f) => JSON.stringify({ type: 'input_audio_buffer.append', audio: Buffer.from(f.buffer, f.byteOffset, f.byteLength).toString('base64') }),
      ready: (m) => m.type === 'session.created',
      onJson: (m, emit) => {
        if (m.type === 'session.created') {
          const sess = (m.session ?? {}) as Record<string, unknown>;
          const id = (m.conversation_id ?? sess.conversation_id ?? sess.id) as string | undefined;
          if (id) emit.sessionId(id);
          // The output rate is set by the voice; take any sample-rate field the session reports.
          const found = JSON.stringify(sess).match(/"(?:output_)?sample_rate"\s*:\s*(\d{4,5})/);
          if (found) outRate = Number(found[1]);
        }
        if (m.type === 'response.output_audio.delta' && typeof m.delta === 'string') {
          const raw = Buffer.from(m.delta, 'base64');
          const pcm = new Int16Array(raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.length - (raw.length % 2)));
          emit.audio(Buffer.from((outRate === 16000 ? pcm : resample(pcm, outRate)).buffer));
        }
        if (m.type === 'conversation.item.input_audio_transcription.completed' && typeof m.transcript === 'string') emit.transcript({ speaker: 'user', text: m.transcript });
        if (m.type === 'response.output_audio_transcript.done' && typeof m.transcript === 'string') emit.transcript({ speaker: 'agent', text: m.transcript });
        if (m.type === 'error') {
          const code = String((m.error as { code?: string } | undefined)?.code ?? '');
          if (/session_(idle_timeout|max_duration_exceeded)/.test(code)) emit.end(code);
        }
      },
    });
  },
  async fetchTranscript(c, conversationId) {
    const conv = await http<{ data?: { created_at?: string } }>('Telnyx', `${BASE}/ai/conversations/${encodeURIComponent(conversationId)}`, { headers: auth(c) }).catch(() => null);
    const t0 = conv?.data?.created_at ? new Date(conv.data.created_at).getTime() : 0;
    const r = await http<{ data: { role: string; text?: string; created_at?: string; sent_at?: string }[] }>('Telnyx', `${BASE}/ai/conversations/${encodeURIComponent(conversationId)}/messages?page[size]=100`, { headers: auth(c) });
    const lines: TranscriptLine[] = r.data.filter((m) => m.text && (m.role === 'assistant' || m.role === 'user')).map((m) => {
      const at = new Date(m.sent_at ?? m.created_at ?? 0).getTime();
      return { speaker: m.role === 'assistant' ? 'agent' : 'user', text: String(m.text), atMs: t0 && at ? Math.max(0, at - t0) : undefined };
    });
    return lines.length ? lines : null;
  },
};
