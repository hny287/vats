import { http, testerPrompt, type Creds, type PlatformAdapter, type RemoteAgent, type RemoteVoice, type Session, type TesterSpec, type TranscriptLine } from './types';
import { FRAME, RATE } from '@/lib/engine/audio';

// Retell AI, from the public API docs and retell-client-js-sdk source (checked 2026-12-06). Not yet run against a real account.
// No telephony: a web call. Retell's "gateway" transport is plain WebRTC (SDP offer over HTTP, Opus audio, a "control"
// data channel), driven here from Node with werift and opusscript.
const BASE = 'https://api.retellai.com';
const auth = (c: Creds) => ({ authorization: `Bearer ${c.apiKey}` });
type Agent = { agent_id: string; agent_name?: string; voice_id?: string; last_modification_timestamp?: number; response_engine?: { type?: string; llm_id?: string }; [k: string]: unknown };
type Llm = { llm_id: string; general_prompt?: string; [k: string]: unknown };

const toAgent = (a: Agent, llm?: Llm | null): RemoteAgent => ({
  remoteId: a.agent_id, name: a.agent_name || a.agent_id,
  config: llm ? { ...a, retell_llm: llm } : a,
  updatedAt: a.last_modification_timestamp ? new Date(a.last_modification_timestamp).toISOString() : undefined,
});

function llmBody(s: TesterSpec) {
  return {
    general_prompt: testerPrompt(s, '{{briefing}}'),
    begin_message: s.firstLine ?? '',
    start_speaker: s.firstLine ? 'agent' : 'user',
    default_dynamic_variables: { briefing: '', marker_token: '' },
    ...(s.modelRef?.model ? { model_config: { type: 'cascading', primary: { model: s.modelRef.model } } } : {}),
    general_tools: (['start_case', 'end_case'] as const).map((name) => ({
      type: 'custom', name, method: 'POST', args_at_root: true, speak_during_execution: false, speak_after_execution: false,
      url: `${s.markersUrl}?tool=${name}&token={{marker_token}}`,
      description: name === 'start_case' ? 'Call just before you begin a test case.' : 'Call right after you finish a test case.',
      parameters: { type: 'object', required: ['case_id'], properties: { case_id: { type: 'string', description: 'The case id from your briefing, e.g. c1.' } } },
    })),
  };
}

export const retell: PlatformAdapter = {
  id: 'retell',
  label: 'Retell',
  canHostTester: true,
  async test(c) {
    try { const r = await http<{ items: unknown[] }>('Retell', `${BASE}/v2/list-agents?limit=1000`, { method: 'POST', headers: auth(c), json: {} }); return { ok: true, detail: `Connected. ${r.items.length} agent${r.items.length === 1 ? '' : 's'} found.` }; }
    catch (e) { return { ok: false, detail: (e as Error).message }; }
  },
  async listAgents(c) {
    const out: Agent[] = [];
    let key = '';
    for (let page = 0; page < 10; page++) {
      const r = await http<{ items: Agent[]; has_more?: boolean; pagination_key?: string }>('Retell', `${BASE}/v2/list-agents?limit=1000${key ? `&pagination_key=${encodeURIComponent(key)}` : ''}`, { method: 'POST', headers: auth(c), json: {} });
      out.push(...r.items);
      if (!r.has_more || !r.pagination_key) break;
      key = r.pagination_key;
    }
    return out.map((a) => toAgent(a));
  },
  async getAgent(c, id) {
    const a = await http<Agent>('Retell', `${BASE}/get-agent/${encodeURIComponent(id)}`, { headers: auth(c) });
    // The prompt and tools live on the agent's Retell LLM, not the agent.
    const llm = a.response_engine?.type === 'retell-llm' && a.response_engine.llm_id ? await http<Llm>('Retell', `${BASE}/get-retell-llm/${encodeURIComponent(a.response_engine.llm_id)}`, { headers: auth(c) }).catch(() => null) : null;
    return toAgent(a, llm);
  },
  async listVoices(c) {
    const r = await http<{ voice_id: string; voice_name: string; provider?: string; gender?: string; accent?: string; preview_audio_url?: string }[]>('Retell', `${BASE}/list-voices`, { headers: auth(c) });
    return r.map((v): RemoteVoice => ({ provider: v.provider ?? 'retell', voiceId: v.voice_id, name: v.voice_name, gender: v.gender, accent: v.accent, previewUrl: v.preview_audio_url }));
  },
  async createTester(c, s) {
    const llm = await http<Llm>('Retell', `${BASE}/create-retell-llm`, { method: 'POST', headers: auth(c), json: llmBody(s) });
    const a = await http<Agent>('Retell', `${BASE}/create-agent`, { method: 'POST', headers: auth(c), json: { agent_name: s.name, response_engine: { type: 'retell-llm', llm_id: llm.llm_id }, voice_id: s.voiceRef?.voiceId ?? 'retell-Cimo' } });
    return toAgent(a, llm);
  },
  async updateTester(c, id, s) {
    const cur = await http<Agent>('Retell', `${BASE}/get-agent/${encodeURIComponent(id)}`, { headers: auth(c) });
    const llmId = cur.response_engine?.llm_id;
    const llm = llmId ? await http<Llm>('Retell', `${BASE}/update-retell-llm/${encodeURIComponent(llmId)}`, { method: 'PATCH', headers: auth(c), json: llmBody(s) }) : null;
    const a = await http<Agent>('Retell', `${BASE}/update-agent/${encodeURIComponent(id)}`, { method: 'PATCH', headers: auth(c), json: { agent_name: s.name, ...(s.voiceRef?.voiceId ? { voice_id: s.voiceRef.voiceId } : {}) } });
    return toAgent(a, llm);
  },
  async deleteAgent(c, id) {
    const cur = await http<Agent>('Retell', `${BASE}/get-agent/${encodeURIComponent(id)}`, { headers: auth(c) }).catch(() => null);
    await http('Retell', `${BASE}/delete-agent/${encodeURIComponent(id)}`, { method: 'DELETE', headers: auth(c) });
    if (cur?.response_engine?.llm_id) await http('Retell', `${BASE}/delete-retell-llm/${encodeURIComponent(cur.response_engine.llm_id)}?force_delete=true`, { method: 'DELETE', headers: auth(c) }).catch(() => {});
  },
  async openSession(c, i) {
    // Retell's per-call override cannot change the prompt, so a tester's briefing only arrives through {{briefing}}.
    // Fail before any call is placed (no minutes spent) when an imported tester's prompt lacks it.
    if (i.role === 'tester' && i.briefing) {
      const prompt = String(((i.agent.config as { retell_llm?: { general_prompt?: string } }).retell_llm?.general_prompt) ?? '');
      if (!prompt.includes('{{briefing}}')) throw new Error('This Retell tester cannot receive the test cases: Retell does not allow changing the prompt per call. Add {{briefing}} to its prompt on Retell (where the cases should go), then press Refetch on the agent, and run again.');
    }
    const call = await http<{ call_id: string; access_token: string; ice_servers?: { urls: string | string[]; username?: string; credential?: string }[] }>('Retell', `${BASE}/v3/create-web-call`, {
      method: 'POST', headers: auth(c),
      json: { agent_id: i.agent.remoteId, metadata: { vats_run_id: i.runId, role: i.role }, retell_llm_dynamic_variables: { briefing: i.briefing ?? '', marker_token: i.markers?.token ?? '', run_id: i.runId } },
    });
    const signal = `${BASE}/webrtc-proxy/${encodeURIComponent(call.call_id)}/v1/webrtc/sessions`;
    return webrtcSession(call.call_id, call.ice_servers, {
      offer: async (sdp) => {
        const r = await fetch(signal, { method: 'POST', headers: { authorization: `Bearer ${call.access_token}`, 'content-type': 'application/json' }, body: JSON.stringify({ identity: 'client', sdp }), signal: AbortSignal.timeout(15_000) });
        if (!r.ok) throw new Error(`Retell: web call signalling ${r.status} ${(await r.text()).slice(0, 200)}`);
        return (await r.json()) as { session_id: string; sdp: string };
      },
      hangUp: async (sessionId) => { await fetch(`${signal}/${encodeURIComponent(sessionId)}`, { method: 'DELETE', headers: { authorization: `Bearer ${call.access_token}` }, signal: AbortSignal.timeout(5000) }).catch(() => {}); },
    });
  },
  async callCost(c, callId) {
    // Retell reports call_cost.combined_cost in cents, once the call has ended.
    const r = await http<{ call_status?: string; call_cost?: { combined_cost?: number } }>('Retell', `${BASE}/v2/get-call/${encodeURIComponent(callId)}`, { headers: auth(c) });
    return r.call_status === 'ended' && typeof r.call_cost?.combined_cost === 'number' ? r.call_cost.combined_cost / 100 : null;
  },
  async fetchTranscript(c, callId) {
    for (let k = 0; k < 6; k++) {
      const r = await http<{ call_status?: string; transcript_object?: { role: string; content: string; words?: { start: number }[] }[] }>('Retell', `${BASE}/v2/get-call/${encodeURIComponent(callId)}`, { headers: auth(c) });
      if ((r.transcript_object?.length && r.call_status === 'ended') || k === 5) {
        const lines: TranscriptLine[] = (r.transcript_object ?? []).filter((t) => t.content && (t.role === 'agent' || t.role === 'user'))
          .map((t) => ({ speaker: t.role === 'agent' ? 'agent' : 'user', text: t.content, atMs: t.words?.[0] ? t.words[0].start * 1000 : undefined }));
        return lines.length ? lines : null;
      }
      await new Promise((res) => setTimeout(res, 5000));
    }
    return null;
  },
};

/**
 * Retell's gateway web call over WebRTC: Opus at 16 kHz in and out, our 20 ms PCM frames on both sides.
 * Signalling is passed in, so the media path can be tested against a local peer (test/webrtc.check.mts).
 */
export async function webrtcSession(callId: string, iceServers: { urls: string | string[]; username?: string; credential?: string }[] | undefined,
  sig: { offer: (sdp: string) => Promise<{ session_id: string; sdp: string }>; hangUp: (sessionId: string) => Promise<void> }): Promise<Session> {
  const { MediaStreamTrack, RTCPeerConnection, RtpHeader, RtpPacket } = await import('werift');
  const { default: OpusScript } = await import('opusscript');
  const enc = new OpusScript(RATE as 16000, 1, OpusScript.Application.VOIP), dec = new OpusScript(RATE as 16000, 1, OpusScript.Application.VOIP);
  const pc = new RTCPeerConnection({ iceServers: (iceServers?.length ? iceServers : [{ urls: 'stun:stun.l.google.com:19302' }]).map((s) => ({ urls: Array.isArray(s.urls) ? s.urls[0] : s.urls, username: s.username, credential: s.credential })) });
  const out = new MediaStreamTrack({ kind: 'audio' });
  const tr = pc.addTransceiver(out, { direction: 'sendrecv' });
  const control = pc.createDataChannel('control');

  const audioCbs: ((f: Int16Array) => void)[] = [];
  let finish!: (r: { reason: string }) => void;
  const ended = new Promise<{ reason: string }>((r) => (finish = r));
  control.onMessage.subscribe((data) => {
    try {
      const m = JSON.parse(String(data)) as { type?: string; state?: string };
      if (m.type === 'status' && (m.state === 'ended' || m.state === 'replaced')) finish({ reason: `retell: call ${m.state}` });
    } catch { /* not JSON */ }
  });
  pc.onTrack.subscribe((track) => {
    track.onReceiveRtp.subscribe((rtp) => {
      try {
        const pcm = dec.decode(rtp.payload);
        const s = new Int16Array(pcm.buffer.slice(pcm.byteOffset, pcm.byteOffset + pcm.length - (pcm.length % 2)));
        for (let k = 0; k + FRAME <= s.length; k += FRAME) { const f = s.slice(k, k + FRAME); audioCbs.forEach((cb) => cb(f)); }
      } catch { /* a bad packet: skip it */ }
    });
  });
  pc.connectionStateChange.subscribe((st) => { if (st === 'failed' || st === 'closed') finish({ reason: `webrtc ${st}` }); });

  // Non-trickle: send the offer once every candidate is in it.
  await pc.setLocalDescription(await pc.createOffer());
  if (pc.iceGatheringState !== 'complete') await new Promise<void>((res) => { const sub = pc.iceGatheringStateChange.subscribe((s) => { if (s === 'complete') { sub.unSubscribe(); res(); } }); setTimeout(res, 5000); });
  const ans = await sig.offer(pc.localDescription!.sdp);
  await pc.setRemoteDescription({ type: 'answer', sdp: ans.sdp });
  await new Promise<void>((res, rej) => {
    if (pc.connectionState === 'connected') return res();
    const sub = pc.connectionStateChange.subscribe((st) => { if (st === 'connected') { sub.unSubscribe(); res(); } if (st === 'failed') rej(new Error('Retell: WebRTC connection failed')); });
    setTimeout(() => rej(new Error('Retell: WebRTC did not connect within 15 s')), 15_000);
  });

  const pt = tr.sender.codec?.payloadType ?? 111;
  let seq = Math.floor(Math.random() * 65535), ts = Math.floor(Math.random() * 2 ** 31);
  const hangUp = async () => {
    try { control.send(JSON.stringify({ type: 'hangup' })); } catch { /* channel closed */ }
    await sig.hangUp(ans.session_id);
  };
  return {
    remoteSessionId: callId, transport: 'webrtc', joined: 'bridged',
    send: (f) => {
      try {
        const payload = enc.encode(Buffer.from(f.buffer, f.byteOffset, f.byteLength), FRAME);
        out.writeRtp(new RtpPacket(new RtpHeader({ payloadType: pt, sequenceNumber: seq, timestamp: ts, marker: false }), payload));
        seq = (seq + 1) & 0xffff; ts = (ts + 960) >>> 0; // Opus RTP clock is 48 kHz: 20 ms = 960
      } catch { /* not connected yet */ }
    },
    onAudio: (cb) => { audioCbs.push(cb); },
    onTranscript: () => {},
    ended,
    close: async () => { await hangUp(); finish({ reason: 'closed by us' }); await pc.close().catch(() => {}); enc.delete(); dec.delete(); },
  };
}
