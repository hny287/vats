// Self-check: Bolna live voices (two-step API, default model per provider) and the tester body, against a stubbed fetch.
import assert from 'node:assert/strict';
const calls: string[] = [];
globalThis.fetch = (async (url: string) => {
  calls.push(String(url));
  const body = String(url).includes('/voices?')
    ? { items: String(url).includes('provider_id=p-el') ? [{ voice_id: 'v1', name: 'Viraj', gender: 'male', accent: 'standard', preview_url: 'https://x/p.mp3' }] : [{ voice_id: 'jenny', name: 'Jenny' }] }
    : { providers: [
        { id: 'p-el', slug: 'elevenlabs', is_supported: true, models: [{ id: 'm1', model_id: 'eleven_flash', is_supported: true }, { id: 'm2', model_id: 'eleven_turbo_v2_5', is_supported: true, default: true }] },
        { id: 'p-az', slug: 'azuretts', is_supported: true, models: [{ id: 'm3', model_id: 'neural', is_supported: true }] },
        { id: 'p-off', slug: 'gone', is_supported: false, models: [{ id: 'm4', model_id: 'x' }] },
      ] };
  return new Response(JSON.stringify(body), { status: 200 });
}) as typeof fetch;
const { bolna } = await import('../lib/adapters/platform/bolna');
const v = await bolna.listVoices!({ apiKey: 'k' });
assert.deepEqual(v.map((x) => [x.provider, x.voiceId, x.model]), [['elevenlabs', 'v1', 'eleven_turbo_v2_5'], ['azuretts', 'jenny', 'neural']]);
assert.ok(calls.some((u) => u.includes('provider_id=p-el&model_id=m2')), 'uses the default model');
assert.ok(!calls.some((u) => u.includes('p-off')), 'skips unsupported providers');
// Tester body: chosen voice + model reach the Bolna config; Azure gets a language, GPT-5 gets temperature 1.
let sent: Record<string, unknown> | null = null;
globalThis.fetch = (async (_u: string, init: RequestInit) => { sent = JSON.parse(String(init.body)); return new Response(JSON.stringify({ agent_id: 'a1' }), { status: 201 }); }) as typeof fetch;
await bolna.createTester!({ apiKey: 'k' }, { name: 'T', persona: 'p', behaviour: 'b', markersUrl: 'https://x/api/markers', voiceRef: { provider: 'azuretts', voiceId: 'jenny', model: 'neural', name: 'Jenny' }, modelRef: { provider: 'openai', model: 'gpt-5.4-mini' } });
const tools = (sent as any).agent_config.tasks[0].tools_config;
assert.deepEqual(tools.synthesizer.provider_config, { voice_id: 'jenny', voice: 'Jenny', model: 'neural', language: 'en' });
assert.deepEqual(tools.llm_agent.llm_config, { provider: 'openai', model: 'gpt-5.4-mini', temperature: 1 });
assert.deepEqual([tools.input, tools.output], [{ provider: 'freeswitch', format: 'linear16' }, { provider: 'freeswitch', format: 'linear16' }]);
assert.equal(tools.transcriber.sampling_rate, 16000);
await assert.rejects(bolna.createTester!({ apiKey: 'k' }, { name: 'T', persona: 'p', behaviour: 'b', markersUrl: 'x' }), /Pick a voice/);
console.log('bolna check ok');
