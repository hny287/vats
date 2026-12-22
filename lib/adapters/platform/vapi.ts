import { phoneLine } from '@/lib/engine/audio';
import { wsSession } from './ws-session';
import { modelFor, voiceFor } from '@/lib/tester-options';
import { http, type Creds, type PlatformTimings, type PlatformAdapter, type RemoteAgent, type TesterSpec, type RemoteVoice, type RemoteModel, testerPrompt } from './types';

// Written from Vapi's public API docs; verified against a real account (runs on 2026-12-05).
// Tool-call webhooks and the websocketCallUrl message shapes are confirmed by those runs.
const BASE = 'https://api.vapi.ai';
const auth = (c: Creds) => ({ authorization: `Bearer ${c.apiKey}` });
type VapiAssistant = { id: string; name?: string; updatedAt?: string; model?: { provider?: string; model?: string; messages?: { role: string; content: string }[] }; [k: string]: unknown };

const toAgent = (a: VapiAssistant): RemoteAgent => ({ remoteId: a.id, name: a.name || a.id, config: a, updatedAt: a.updatedAt });

let modelCache: { at: number; models: RemoteModel[] } | null = null;
const VOICE_PROVIDERS = ['vapi', '11labs', 'cartesia', 'deepgram', 'openai', 'azure', 'rime-ai'];

const MARKER_TOOLS = (url: string) => ['start_case', 'end_case'].map((name) => ({
  type: 'function',
  function: { name, description: name === 'start_case' ? 'Call just before you begin a test case.' : 'Call right after you finish a test case.', parameters: { type: 'object', properties: { case_id: { type: 'string', description: 'The case id from your briefing, for example c1.' } }, required: ['case_id'] } },
  server: { url },
  // Non-blocking: the tester goes on talking while VATS records the marker, instead of waiting for the reply (0.5 to
  // several seconds of dead air at every case change). What to do next is in its briefing.
  async: true,
  // Silent: without this Vapi speaks a filler ("This will just take a sec", "One moment") while the tool runs, which a
  // real caller wouldn't say. An empty request-start message replaces it (docs.vapi.ai/tools/custom-tools).
  messages: [{ type: 'request-start', content: '' }],
}));

/**
 * A tester made elsewhere (imported) has no {{briefing}} slot and no marker tools. For this call only,
 * override its model: same prompt + the briefing appended, its own tools + start_case/end_case.
 * The assistant stored on Vapi is not changed. Testers we created already have both, so nothing is added.
 */
export function briefImported(config: Record<string, unknown>, briefing: string, markersUrl?: string) {
  const model = config.model as { provider?: string; messages?: { role: string; content?: string }[]; tools?: { function?: { name?: string } }[] } | undefined;
  // Only an imported Vapi assistant has a model object. Testers created in VATS store our own fields (model is a label) and already have the slot and tools.
  if (!model || typeof model !== 'object' || !model.provider) return {};
  const messages = model.messages ?? [];
  const hasSlot = messages.some((m) => m.content?.includes('{{briefing}}'));
  const tools = model.tools ?? [];
  const hasMarkers = tools.some((t) => t.function?.name === 'start_case');
  if (hasSlot && (hasMarkers || !markersUrl)) return {};
  const add = [
    'You are now acting as a test caller. Stay in your persona above. Never say that you are a test.',
    'Work through the test cases below in order. Call start_case before each case and end_case after it. After the last case, say goodbye and end the call.',
    '', briefing,
  ].join('\n');
  const sys = messages.findIndex((m) => m.role === 'system');
  const nextMessages = hasSlot ? messages : sys >= 0 ? messages.map((m, k) => (k === sys ? { ...m, content: `${m.content ?? ''}\n\n${add}` } : m)) : [{ role: 'system', content: add }, ...messages];
  return { model: { ...model, messages: nextMessages, tools: hasMarkers || !markersUrl ? tools : [...tools, ...MARKER_TOOLS(markersUrl)] } };
}

/** A tester VATS created: its stored config holds the spec it was made from (persona, model, voice…). */
function ownTesterSpec(config: Record<string, unknown>, markersUrl: string): TesterSpec | null {
  const c = config as Partial<TesterSpec> & { model?: unknown };
  if (typeof c.persona !== 'string' || typeof c.behaviour !== 'string') return null;
  return { ...c, name: '', persona: c.persona, behaviour: c.behaviour, model: typeof c.model === 'string' ? c.model : undefined, markersUrl };
}

function testerBody(s: TesterSpec) {
  const m = s.modelRef ?? modelFor('vapi', s.model), v = s.voiceRef ? { vapi: s.voiceRef } : voiceFor('vapi', s.voice);
  const system = testerPrompt(s, '{{briefing}}');
  return {
    name: s.name,
    firstMessageMode: s.firstLine ? 'assistant-speaks-first' : 'assistant-waits-for-user',
    ...(s.firstLine ? { firstMessage: s.firstLine } : {}),
    model: { provider: m?.provider ?? 'openai', model: m?.model ?? 'gpt-4.1', messages: [{ role: 'system', content: system }], tools: MARKER_TOOLS(s.markersUrl) },
    // Vapi rejects unknown voice keys (400 "voice.property name should not exist"): send only what it takes.
    ...(v?.vapi ? { voice: (({ provider, voiceId, model }: { provider: string; voiceId: string; model?: string }) => ({ provider, voiceId, ...(model ? { model } : {}) }))(v.vapi) } : {}),
  };
}

export const vapi: PlatformAdapter = {
  id: 'vapi',
  label: 'Vapi',
  canHostTester: true,
  async test(c) {
    try { const a = await http<VapiAssistant[]>('Vapi', `${BASE}/assistant?limit=100`, { headers: auth(c) }); return { ok: true, detail: `Connected. ${a.length} assistant${a.length === 1 ? '' : 's'} found.` }; }
    catch (e) { return { ok: false, detail: (e as Error).message }; }
  },
  async listAgents(c) { return (await http<VapiAssistant[]>('Vapi', `${BASE}/assistant?limit=1000`, { headers: auth(c) })).map(toAgent); },
  async getAgent(c, id) {
    const a = await http<VapiAssistant>('Vapi', `${BASE}/assistant/${encodeURIComponent(id)}`, { headers: auth(c) });
    // Tools attached by id live outside the assistant; fetch each so the snapshot is complete.
    const ids = ((a.model as { toolIds?: string[] } | undefined)?.toolIds ?? []).slice(0, 50);
    if (ids.length) (a as Record<string, unknown>).resolvedTools = await Promise.all(ids.map((t) => http<Record<string, unknown>>('Vapi', `${BASE}/tool/${encodeURIComponent(t)}`, { headers: auth(c) }).catch((e) => ({ id: t, error: (e as Error).message }))));
    return toAgent(a);
  },
  async listVoices(c) {
    // ponytail: first page per provider (Vapi caps at 100); add paging or a search box against the API if people need the long tail.
    const lists = await Promise.all(VOICE_PROVIDERS.map((p) => http<Record<string, unknown>[]>('Vapi', `${BASE}/voice-library/${p}`, { headers: auth(c) }).catch(() => [])));
    return lists.flat().filter((v) => v.providerId && v.provider && !v.isDeleted).map((v): RemoteVoice => ({
      provider: String(v.provider), voiceId: String(v.providerId), name: String(v.name ?? v.providerId),
      gender: v.gender ? String(v.gender) : undefined, accent: v.accent ? String(v.accent) : undefined,
      language: v.languageCode ? String(v.languageCode) : undefined, previewUrl: typeof v.previewUrl === 'string' ? v.previewUrl : undefined,
    }));
  },
  async listModels() {
    // Vapi has no model-list endpoint; its public OpenAPI spec enumerates every model id it accepts per provider.
    if (!modelCache || Date.now() - modelCache.at > 3_600_000) {
      const spec = await http<{ components: { schemas: Record<string, { properties?: Record<string, { enum?: string[] }> }> } }>('Vapi', `${BASE}/api-json`);
      const out: RemoteModel[] = [];
      for (const [name, sc] of Object.entries(spec.components.schemas)) {
        if (!/Model$/.test(name) || /^(Workflow|Eval)/.test(name)) continue;
        const provider = sc.properties?.provider?.enum?.[0], models = sc.properties?.model?.enum;
        if (provider && models) for (const model of models) out.push({ provider, model });
      }
      modelCache = { at: Date.now(), models: out };
    }
    return modelCache.models;
  },
  async deleteAgent(c, id) { await http('Vapi', `${BASE}/assistant/${encodeURIComponent(id)}`, { method: 'DELETE', headers: auth(c) }); },
  async createTester(c, s) { return toAgent(await http<VapiAssistant>('Vapi', `${BASE}/assistant`, { method: 'POST', headers: auth(c), json: testerBody(s) })); },
  async updateTester(c, id, s) { return toAgent(await http<VapiAssistant>('Vapi', `${BASE}/assistant/${encodeURIComponent(id)}`, { method: 'PATCH', headers: auth(c), json: testerBody(s) })); },
  async openSession(c, i) {
    const call = await http<{ id: string; transport?: { websocketCallUrl?: string }; monitor?: { controlUrl?: string } }>('Vapi', `${BASE}/call`, {
      method: 'POST', headers: auth(c),
      json: {
        assistantId: i.agent.remoteId,
        ...(i.briefing || i.waitForGreeting ? { assistantOverrides: {
          ...(i.briefing ? { variableValues: { briefing: i.briefing, run_id: i.runId }, ...briefImported(i.agent.config, i.briefing, i.markers?.url) } : {}),
          // Testers made in VATS before markers were non-blocking still have blocking ones stored on Vapi: for this call,
          // send the model as VATS would create it today. The assistant stored on Vapi isn't changed.
          ...(() => { const s = i.markers && ownTesterSpec(i.agent.config, i.markers.url); return s ? { model: testerBody(s).model } : {}; })(),
          // The target greets first: listen and answer it. Speaking our own first line too makes both talk at once, and
          // a Vapi target doesn't hear words spoken over its greeting (a run once deadlocked that way and ended at 26 s).
          // Its own fixed first line goes too: in this mode Vapi plays it on the first fragment it hears, i.e. over the
          // greeting. And it waits for 1.2 s of quiet (Vapi's default is 0.4 s), so pauses inside the greeting don't
          // count as the target being done. Only the tester's session changes; the target under test is untouched.
          ...(i.waitForGreeting ? { firstMessageMode: 'assistant-waits-for-user', firstMessage: '' } : {}),
          // Smart endpointing: the tester judges whether the other side's sentence sounds finished, as a person would,
          // instead of taking any 1 s pause as its turn (it kept cutting into the target's pauses mid-answer).
          ...(i.role === 'tester' ? { startSpeakingPlan: { waitSeconds: i.waitForGreeting ? 1.2 : 0.6, smartEndpointingEnabled: 'livekit' } } : {}),
        } } : {}),
        // Phone line: Vapi's telephone format both ways, so the agent hears and speaks like on a phone call.
        transport: { provider: 'vapi.websocket', audioFormat: i.phoneLine ? { format: 'mulaw', container: 'raw', sampleRate: 8000 } : { format: 'pcm_s16le', container: 'raw', sampleRate: 16000 } },
      },
    });
    const url = call.transport?.websocketCallUrl;
    // Closing our socket does not end a Vapi call (it waits for its silence timeout, billed). Hang up explicitly.
    // Report what Vapi answers instead of swallowing it: a stopped run once left both calls open until Vapi's silence
    // timeout (~37 s, billed) although the control URL was there. If the control route fails, the session also says
    // end-call over its own socket (see the session's bye below).
    const hangUp = async () => {
      if (!call.monitor?.controlUrl) return; // no control URL: the session's end-call over its own socket ends the call (Vapi confirms it within seconds)
      try {
        const r = await fetch(call.monitor.controlUrl, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ type: 'end-call' }), signal: AbortSignal.timeout(5000) });
        if (!r.ok) console.warn(`[vapi ${call.id}] end-call via controlUrl: ${r.status} ${(await r.text()).slice(0, 200)}`);
        else console.log(`[vapi ${call.id}] end-call via controlUrl: ${r.status}`);
      } catch (e) { console.warn(`[vapi ${call.id}] end-call via controlUrl failed: ${(e as Error).message}`); }
    };
    if (!url) { await hangUp(); throw new Error('Vapi did not return a websocketCallUrl for the call.'); }
    const line = i.phoneLine ? phoneLine() : null;
    const session = await wsSession({
      url, remoteSessionId: call.id, bye: { type: 'end-call' },
      ...(line ? { encodeOut: (f: Int16Array) => line.toPhone(f), decodeIn: (b: Buffer) => { const p = line.fromPhone(b); return Buffer.from(p.buffer, p.byteOffset, p.byteLength); } } : {}),
      onJson: (m, emit) => {
        if (m.type === 'transcript' && m.transcriptType === 'final' && typeof m.transcript === 'string') emit.transcript({ speaker: m.role === 'user' ? 'user' : 'agent', text: m.transcript });
        if (m.type === 'status-update' && m.status === 'ended') emit.end(String(m.endedReason ?? 'call ended'));
        // Not 'hang': Vapi sends it when the assistant is slow to answer, not when it hangs up.
      },
    }).catch(async (e) => { await hangUp(); throw e; });
    const close = session.close.bind(session);
    session.close = async () => { await hangUp(); await close(); };
    // Live call control: add a system message and have the assistant reply right away. The control URL isn't in the
    // response that creates the call, but the call record has it.
    let control = call.monitor?.controlUrl;
    session.nudge = async (instruction) => {
      control ??= (await http<{ monitor?: { controlUrl?: string } }>('Vapi', `${BASE}/call/${encodeURIComponent(call.id)}`, { headers: auth(c) })).monitor?.controlUrl;
      if (!control) throw new Error('Vapi gave this call no control URL');
      const r = await fetch(control, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ type: 'add-message', message: { role: 'system', content: instruction }, triggerResponseEnabled: true }), signal: AbortSignal.timeout(10_000) });
      if (!r.ok) throw new Error(`Vapi control ${r.status}: ${(await r.text()).slice(0, 200)}`);
    };
    return session;
  },
  async callCost(c, callId) {
    const r = await http<{ cost?: number; endedAt?: string }>('Vapi', `${BASE}/call/${encodeURIComponent(callId)}`, { headers: auth(c) });
    return r.endedAt && typeof r.cost === 'number' ? r.cost : null;
  },
  async timings(c, callId) {
    type T = { transcriberLatency?: number; endpointingLatency?: number; modelLatency?: number; voiceLatency?: number; turnLatency?: number };
    const call = await http<{ endedAt?: string; artifact?: { performanceMetrics?: T & { turnLatencies?: T[]; transcriberLatencyAverage?: number; endpointingLatencyAverage?: number; modelLatencyAverage?: number; voiceLatencyAverage?: number; turnLatencyAverage?: number; toTransportLatencyAverage?: number; fromTransportLatencyAverage?: number } } }>('Vapi', `${BASE}/call/${encodeURIComponent(callId)}`, { headers: auth(c) });
    const p = call.artifact?.performanceMetrics;
    if (!call.endedAt || !p) return null;
    const n = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? Math.round(v) : null);
    const out: PlatformTimings = {
      avg: { transcriber: n(p.transcriberLatencyAverage), endpointing: n(p.endpointingLatencyAverage), model: n(p.modelLatencyAverage), voice: n(p.voiceLatencyAverage), total: n(p.turnLatencyAverage) },
      turns: (p.turnLatencies ?? []).map((t) => ({ transcriber: n(t.transcriberLatency), endpointing: n(t.endpointingLatency), model: n(t.modelLatency), voice: n(t.voiceLatency), total: n(t.turnLatency) })),
      // Vapi's "transport" is its connection to VATS: from VATS to Vapi, and back.
      network: { toPlatform: n(p.fromTransportLatencyAverage), fromPlatform: n(p.toTransportLatencyAverage) },
    };
    return out;
  },
  async fetchTranscript(c, callId) {
    const call = await http<{ artifact?: { messages?: { role: string; message?: string; secondsFromStart?: number }[] } }>('Vapi', `${BASE}/call/${encodeURIComponent(callId)}`, { headers: auth(c) });
    const msgs = call.artifact?.messages?.filter((m) => (m.role === 'bot' || m.role === 'assistant' || m.role === 'user') && m.message);
    return msgs?.length ? msgs.map((m) => ({ speaker: m.role === 'user' ? 'user' : 'agent', text: m.message!, atMs: m.secondsFromStart !== undefined ? Math.round(m.secondsFromStart * 1000) : undefined })) : null;
  },
};
