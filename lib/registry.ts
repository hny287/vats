export type KindId = 'platform' | 'room' | 'vad' | 'stt' | 'llm' | 'storage' | 'notify';
export type Source = 'built-in' | 'cloud' | 'local container';
export type AdapterStatus = 'active' | 'available' | 'failing' | 'not configured';
export type Adapter = { id: string; kind: KindId; name: string; version: string; source: Source; status: AdapterStatus; usedBy: string; isDefault?: boolean; note?: string };
export type Kind = { id: KindId; label: string; iface: string; file: string; what: string; stub: string };

export const KINDS: Kind[] = [
  { id: 'platform', label: 'Platform connectors', iface: 'PlatformAdapter', file: 'adapters/platform', what: 'Fetch agents, start a REST session, put it in the room, fetch transcripts.',
    stub: `export const myPlatform: PlatformAdapter = {
  id: 'my-platform',
  listAgents: async (conn) => [],
  openSession: async (conn, agent, { runId, room, briefing }) => ({ joined: 'bridged', transport: 'websocket', audioIn, audioOut, ended, close }),
  fetchTranscript: async (conn, session) => null,
};` },
  { id: 'room', label: 'Room server', iface: 'RoomAdapter', file: 'adapters/room', what: 'Creates a room per run, issues tokens, carries each side as its own track.',
    stub: `export const myRoom: RoomAdapter = {
  id: 'my-room',
  createRoom: async (runId) => ({ url, name }),
  token: async (room, identity) => '',
  deleteRoom: async (room) => {},
};` },
  { id: 'vad', label: 'Voice activity (VAD)', iface: 'VadAdapter', file: 'adapters/vad', what: 'Runs on each track separately and emits speech start/stop on the room clock.',
    stub: `export const myVad: VadAdapter = {
  id: 'my-vad',
  create: (opts) => ({ push: (frame: Pcm16Frame) => [] as SpeechEvent[], flush: () => [] }),
};` },
  { id: 'stt', label: 'Speech to text (our listener)', iface: 'SttAdapter', file: 'adapters/stt', what: 'Transcribes each track separately. Turns are labelled by track, so no diarisation.',
    stub: `export const mySTT: SttAdapter = {
  id: 'my-stt',
  transcribe: async (audio: Uint8Array, { language }) => ({ segments: [{ start, end, text }] }),
};` },
  { id: 'llm', label: 'LLM (judge, splitter)', iface: 'LlmAdapter', file: 'adapters/llm', what: 'Runs the Mastra scorer agents. Any Vercel AI SDK model or OpenAI-compatible server.',
    stub: `export const myLLM: LlmAdapter = {
  id: 'my-llm',
  model: (config) => createOpenAICompatible({ baseURL: config.url })(config.model),
};` },
  { id: 'storage', label: 'Recording storage', iface: 'StorageAdapter', file: 'adapters/storage', what: 'Stores per-track recordings and exports.',
    stub: `export const myStore: StorageAdapter = {
  id: 'my-store',
  put: async (key, bytes) => {}, get: async (key) => new Uint8Array(), url: async (key) => '',
};` },
  { id: 'notify', label: 'Notifications', iface: 'NotifyAdapter', file: 'adapters/notify', what: 'Sends run results and regression alerts.',
    stub: `export const myNotify: NotifyAdapter = {
  id: 'my-notify',
  send: async (event: 'run.finished' | 'alert.opened', payload) => {},
};` },
];

export const ADAPTERS: Adapter[] = [
  { id: 'vapi', kind: 'platform', name: 'Vapi', version: '1.4.0', source: 'built-in', status: 'active', usedBy: '7 agents · 1 connection', isDefault: true },
  { id: 'bolna', kind: 'platform', name: 'Bolna', version: '1.2.1', source: 'built-in', status: 'active', usedBy: '4 agents · 1 connection' },
  { id: 'telnyx', kind: 'platform', name: 'Telnyx', version: '0.9.0', source: 'built-in', status: 'failing', usedBy: '1 connection', note: '401: API key revoked' },
  { id: 'livekit-agents', kind: 'platform', name: 'LiveKit Agents', version: '0.8.0', source: 'built-in', status: 'available', usedBy: '2 agents' },
  { id: 'twilio', kind: 'platform', name: 'Twilio', version: '0.6.0', source: 'built-in', status: 'not configured', usedBy: '—' },
  { id: 'custom-ws', kind: 'platform', name: 'Custom WebSocket', version: '1.0.0', source: 'built-in', status: 'active', usedBy: '1 agent' },
  { id: 'livekit', kind: 'room', name: 'LiveKit server', version: '1.9.4', source: 'local container', status: 'active', usedBy: 'all runs', isDefault: true, note: 'livekit/livekit-server · vats-livekit' },
  { id: 'silero', kind: 'vad', name: 'Silero VAD', version: '5.1', source: 'built-in', status: 'active', usedBy: 'all runs', isDefault: true },
  { id: 'energy', kind: 'vad', name: 'Energy VAD (simple)', version: '1.0', source: 'built-in', status: 'available', usedBy: '—', note: 'Loudness threshold; no model' },
  { id: 'deepgram', kind: 'stt', name: 'Deepgram Nova-3', version: 'api v1', source: 'cloud', status: 'active', usedBy: '1 sheet', isDefault: true },
  { id: 'openai-stt', kind: 'stt', name: 'OpenAI gpt-4o-transcribe', version: 'api v1', source: 'cloud', status: 'failing', usedBy: '—', note: '429 quota exceeded' },
  { id: 'faster-whisper', kind: 'stt', name: 'faster-whisper large-v3', version: '1.1.0', source: 'local container', status: 'available', usedBy: '—', note: 'GPU · ghcr.io/vats/faster-whisper' },
  { id: 'whisper-cpp', kind: 'stt', name: 'whisper.cpp server', version: '1.7', source: 'local container', status: 'not configured', usedBy: '—', note: 'CPU only' },
  { id: 'anthropic', kind: 'llm', name: 'Anthropic · claude-sonnet-5-5', version: 'ai-sdk 4', source: 'cloud', status: 'active', usedBy: '1 sheet · 2 roles', isDefault: true },
  { id: 'azure', kind: 'llm', name: 'Azure OpenAI · gpt-4.1', version: 'ai-sdk 4', source: 'cloud', status: 'active', usedBy: '1 sheet' },
  { id: 'ollama', kind: 'llm', name: 'Ollama · qwen3-32b', version: '0.9', source: 'local container', status: 'available', usedBy: '—', note: 'GPU' },
  { id: 'vllm', kind: 'llm', name: 'vLLM · llama-3.3-70b', version: '0.8', source: 'local container', status: 'not configured', usedBy: '—' },
  { id: 'disk', kind: 'storage', name: 'Local disk', version: '—', source: 'built-in', status: 'active', usedBy: '4.2 GB', isDefault: true, note: '/var/lib/vats/recordings' },
  { id: 's3', kind: 'storage', name: 'S3-compatible', version: '—', source: 'cloud', status: 'not configured', usedBy: '—' },
  { id: 'webhook', kind: 'notify', name: 'Webhooks', version: '—', source: 'built-in', status: 'active', usedBy: '2 endpoints', isDefault: true },
  { id: 'slack', kind: 'notify', name: 'Slack', version: '—', source: 'cloud', status: 'available', usedBy: '—' },
  { id: 'email', kind: 'notify', name: 'Email (SMTP)', version: '—', source: 'built-in', status: 'not configured', usedBy: '—' },
];

