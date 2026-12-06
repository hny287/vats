/** Voices and models a tester can use per platform, with the exact values each platform's API expects. */
export type VoiceOption = { label: string; vapi?: { provider: string; voiceId: string } };
export type ModelOption = { label: string; provider: string; model: string };

export const VOICES: Record<string, VoiceOption[]> = {
  vapi: [
    { label: 'ElevenLabs · Rachel (calm, US female)', vapi: { provider: '11labs', voiceId: '21m00Tcm4TlvDq8ikWAM' } },
    { label: 'ElevenLabs · Adam (deep, US male)', vapi: { provider: '11labs', voiceId: 'pNInz6obpgDQGcFmaJgB' } },
    { label: 'Azure · Jenny (US female)', vapi: { provider: 'azure', voiceId: 'en-US-JennyNeural' } },
    { label: 'Azure · Guy (US male)', vapi: { provider: 'azure', voiceId: 'en-US-GuyNeural' } },
    { label: 'Azure · Neerja (Indian English female)', vapi: { provider: 'azure', voiceId: 'en-IN-NeerjaNeural' } },
    { label: 'Deepgram · Asteria (US female)', vapi: { provider: 'deepgram', voiceId: 'asteria' } },
    { label: 'Deepgram · Orion (US male)', vapi: { provider: 'deepgram', voiceId: 'orion' } },
  ],
  bolna: [{ label: 'Azure · Neerja (Indian English female)' }, { label: 'ElevenLabs · Rachel (calm, US female)' }, { label: 'Polly · Joanna (US female)' }],
};
export const MODELS: Record<string, ModelOption[]> = {
  vapi: [
    { label: 'OpenAI · gpt-4.1', provider: 'openai', model: 'gpt-4.1' },
    { label: 'OpenAI · gpt-4.1-mini', provider: 'openai', model: 'gpt-4.1-mini' },
    { label: 'OpenAI · gpt-4o', provider: 'openai', model: 'gpt-4o' },
    { label: 'Anthropic · claude-sonnet-5-5', provider: 'anthropic', model: 'claude-sonnet-5-5' },
    { label: 'Anthropic · claude-haiku-5-5', provider: 'anthropic', model: 'claude-haiku-5-5' },
    { label: 'Google · gemini-2.5-flash', provider: 'google', model: 'gemini-2.5-flash' },
  ],
  // Bolna has no model-list endpoint: these are the models its create-agent docs list (checked 2026-12-06).
  bolna: [
    { label: 'OpenAI · gpt-5.4-mini', provider: 'openai', model: 'gpt-5.4-mini' },
    { label: 'OpenAI · gpt-5.5', provider: 'openai', model: 'gpt-5.5' },
    { label: 'OpenAI · gpt-4.1', provider: 'openai', model: 'gpt-4.1' },
    { label: 'OpenAI · gpt-4.1-mini', provider: 'openai', model: 'gpt-4.1-mini' },
    { label: 'OpenAI · gpt-4o', provider: 'openai', model: 'gpt-4o' },
    { label: 'Anthropic · claude-sonnet-5', provider: 'anthropic', model: 'claude-sonnet-5' },
    { label: 'Anthropic · claude-haiku-4-5-20251001', provider: 'anthropic', model: 'claude-haiku-4-5-20251001' },
    { label: 'Google · gemini-2.5-flash', provider: 'google', model: 'gemini-2.5-flash' },
    { label: 'Google · gemini-3.5-flash', provider: 'google', model: 'gemini-3.5-flash' },
    { label: 'Google · gemini-2.5-pro', provider: 'google', model: 'gemini-2.5-pro' },
    { label: 'DeepSeek · deepseek-v4-flash', provider: 'deepseek', model: 'deepseek-v4-flash' },
  ],
};
export const voiceFor = (platform: string, label?: string) => VOICES[platform]?.find((v) => v.label === label);
export const modelFor = (platform: string, label?: string) => MODELS[platform]?.find((m) => m.label === label) ?? MODELS[platform]?.find((m) => m.model === label);
