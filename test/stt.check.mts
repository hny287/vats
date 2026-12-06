// Self-check: every STT provider offered on Scorer models maps to a wired transcription provider.
import assert from 'node:assert/strict';
import { STT_PROVIDERS } from '../lib/mock';
import { sttFor } from '../worker/stt';
const expect: Record<string, string> = { 'OpenAI (Whisper, gpt-4o-transcribe)': 'gpt-4o-transcribe', Deepgram: 'nova-3', AssemblyAI: 'best', ElevenLabs: 'scribe_v1', Groq: 'whisper-large-v3-turbo', Gladia: 'default', 'Rev.ai': 'machine', 'Azure OpenAI (Whisper)': 'whisper', Fal: 'whisper', 'faster-whisper (local container)': 'gpt-4o-transcribe', 'whisper.cpp server (local)': 'gpt-4o-transcribe', 'OpenAI-compatible': 'gpt-4o-transcribe' };
for (const p of STT_PROVIDERS) assert.equal(sttFor(p)?.defaultModel, expect[p], p);
console.log(`stt check ok: ${STT_PROVIDERS.length} providers`);
