export type Creds = Record<string, string>;
export type RemoteAgent = { remoteId: string; name: string; config: Record<string, unknown>; updatedAt?: string };
export type RemoteVoice = { provider: string; voiceId: string; name: string; gender?: string; accent?: string; language?: string; previewUrl?: string; /** TTS model the voice belongs to, when the platform needs it (Bolna). */ model?: string };
export type VoiceRef = { provider: string; voiceId: string; model?: string; name?: string };
export type RemoteModel = { provider: string; model: string };
export type TesterSpec = { name: string; persona: string; tonality?: string; behaviour: string; voice?: string; voiceRef?: VoiceRef; modelRef?: RemoteModel; model?: string; firstLine?: string; patience?: number; markersUrl: string };

/** The tester's system prompt. Character only; the situation and goals arrive per run in the briefing slot. */
export function testerPrompt(s: TesterSpec, slot: string) {
  return [
    'You are a caller in a phone conversation with a voice agent. Stay in character the whole call. Never say or hint that this is a test.',
    `PERSONA (who you are): ${s.persona}`,
    ...(s.tonality ? [`TONALITY (how you sound): ${s.tonality}`] : []),
    `BEHAVIOUR (how you act): ${s.behaviour}`,
    ...(s.patience ? [`PATIENCE: ${['very low', 'low', 'medium', 'high', 'very high'][s.patience - 1]}.`] : []),
    '', 'Your situation, details and goals come only from the test cases below. Work through them in order. Call start_case before each case and end_case after it. After the last case, say goodbye and end the call.',
    '', slot,
  ].join('\n');
}
export type TranscriptLine = { speaker: 'agent' | 'user'; text: string; atMs?: number };

/** One side's live audio: 16 kHz PCM16 mono in 20 ms frames, both directions. */
export interface Session {
  remoteSessionId?: string;
  transport: 'websocket' | 'webrtc' | 'livekit';
  joined: 'direct' | 'bridged';
  /** Audio from the room to the platform. */
  send(frame: Int16Array): void;
  onAudio(cb: (frame: Int16Array) => void): void;
  onTranscript(cb: (line: TranscriptLine) => void): void;
  ended: Promise<{ reason: string }>;
  close(): Promise<void>;
  /** Make the agent respond now, with an instruction (platforms that support it): used when a tester goes silent. */
  nudge?(instruction: string): Promise<void>;
}

export type OpenSessionInput = {
  runId: string;
  role: 'tester' | 'target';
  agent: { remoteId: string; config: Record<string, unknown> };
  briefing?: string;
  markers?: { url: string; token: string };
  /** Tester only: the target opens with a greeting, so the tester must wait and answer it instead of speaking first. */
  waitForGreeting?: boolean;
  /** Phone-line audio: 8 kHz mu-law between VATS and the platform, like a phone call (platforms in PHONE_LINE_PLATFORMS). */
  phoneLine?: boolean;
};

/** A platform's own timing for one session, as it reports it (ms). Shown beside VATS's measurements as a cross-check. */
export type PlatformTimings = {
  /** Averages over the agent's turns: hearing, deciding the caller finished, model, voice, and their total. */
  avg: { transcriber: number | null; endpointing: number | null; model: number | null; voice: number | null; total: number | null };
  turns: { transcriber: number | null; endpointing: number | null; model: number | null; voice: number | null; total: number | null }[];
  /** Network delay between the platform and VATS's connection, each way, when the platform reports it. */
  network: { toPlatform: number | null; fromPlatform: number | null };
};

export interface PlatformAdapter {
  id: string;
  label: string;
  canHostTester: boolean;
  test(creds: Creds): Promise<{ ok: boolean; detail: string }>;
  listAgents(creds: Creds): Promise<RemoteAgent[]>;
  getAgent(creds: Creds, remoteId: string): Promise<RemoteAgent>;
  /** Voices the platform offers this account, fetched live. */
  listVoices?(creds: Creds): Promise<RemoteVoice[]>;
  /** LLMs the platform accepts for an agent, fetched live. */
  listModels?(creds: Creds): Promise<RemoteModel[]>;
  createTester?(creds: Creds, spec: TesterSpec): Promise<RemoteAgent>;
  /** Delete the agent on the platform itself. */
  deleteAgent?(creds: Creds, remoteId: string): Promise<void>;
  updateTester?(creds: Creds, remoteId: string, spec: TesterSpec): Promise<RemoteAgent>;
  openSession(creds: Creds, input: OpenSessionInput): Promise<Session>;
  fetchTranscript?(creds: Creds, remoteSessionId: string): Promise<TranscriptLine[] | null>;
  /** What the platform charged for this session, in US dollars; null while it is not final yet. */
  callCost?(creds: Creds, remoteSessionId: string): Promise<number | null>;
  /** The platform's own per-turn timing for a finished session; null while it is not final yet. */
  timings?(creds: Creds, remoteSessionId: string): Promise<PlatformTimings | null>;
}

export class PlatformError extends Error {
  constructor(public platform: string, public status: number, message: string) { super(`${platform}: ${message}`); }
}

export async function http<T>(platform: string, url: string, init: RequestInit & { json?: unknown } = {}): Promise<T> {
  const { json, ...rest } = init;
  const res = await fetch(url, { ...rest, body: json === undefined ? rest.body : JSON.stringify(json), headers: { ...(json === undefined ? {} : { 'content-type': 'application/json' }), ...rest.headers }, signal: rest.signal ?? AbortSignal.timeout(20_000) });
  const text = await res.text();
  if (!res.ok) throw new PlatformError(platform, res.status, `${res.status} ${text.slice(0, 300) || res.statusText}`);
  return (text ? JSON.parse(text) : null) as T;
}
