// Self-check: designTester parses structured output and snaps bad voice/model picks to valid options.
import assert from 'node:assert/strict';
import { MockLanguageModelV3 } from 'ai/test';
import { designSheet, designSuite, designTester, normaliseWeights } from '../lib/server/assist-core';
import { briefImported } from '../lib/adapters/platform/vapi';
const out = { name: 'Angry owner', persona: 'Sam, café owner.', tonality: 'Clipped.', behaviour: 'Interrupts.', patience: 9, firstLine: 'My order is broken.', voice: 'Nonexistent voice', model: 'OpenAI · gpt-4o', notes: 'Refund pressure.' };
const model = new MockLanguageModelV3({ doGenerate: async () => ({ content: [{ type: 'text', text: JSON.stringify(out) }], finishReason: 'stop', usage: { inputTokens: 10, outputTokens: 10, totalTokens: 20 }, warnings: [] }) as never });
const d = await designTester(model, 'an angry café owner wanting a refund', 'vapi');
assert.equal(d.name, 'Angry owner');
assert.equal(d.tonality, 'Clipped.');
assert.equal(d.patience, 5);                                  // clamped
assert.equal(d.voice, 'ElevenLabs · Rachel (calm, US female)'); // invalid → first option
assert.equal(d.model, 'OpenAI · gpt-4o');                      // valid kept
console.log('assist check ok');

// Imported tester: briefing appended to its own system prompt, marker tools added, its own tools kept.
const imported = { model: { provider: 'openai', model: 'gpt-4o', messages: [{ role: 'system', content: 'You are Dana.' }], tools: [{ type: 'function', function: { name: 'lookup' } }] } };
const o = briefImported(imported, 'CASE c1: refund', 'https://x/api/markers') as { model: { messages: { content: string }[]; tools: { function: { name: string } }[] } };
assert.match(o.model.messages[0].content, /^You are Dana\.[\s\S]*CASE c1: refund$/);
assert.deepEqual(o.model.tools.map((t) => t.function.name), ['lookup', 'start_case', 'end_case']);
assert.equal(imported.model.messages[0].content, 'You are Dana.');          // stored config untouched
// Tester we created (has slot + markers): nothing overridden.
const ours = { model: { messages: [{ role: 'system', content: 'x {{briefing}}' }], tools: [{ function: { name: 'start_case' } }] } };
assert.deepEqual(briefImported(ours, 'b', 'https://x'), {});
// Tester created in VATS: config holds our form fields (model is a label string). Must not override (Vapi 400: no provider).
assert.deepEqual(briefImported({ persona: 'p', model: 'OpenAI · gpt-4.1' }, 'b', 'https://x'), {});
console.log('import briefing check ok');

// Suite: bad category snapped, incomplete case dropped, tags cleaned, count respected; target prompt reaches the model.
let seen = '';
const suiteOut = { suiteName: 'Damaged orders', assumptions: '', cases: [
  { title: 'Partial damage refund', category: 'Refunds', tags: ['Refund', 'Damage', 'x', 'y'], intent: 'Get refund', details: 'Order #48213', expected: 'Verifies order, offers refund' },
  { title: 'No outcome', category: 'Policy', tags: [], intent: 'x', details: '', expected: '' },
  { title: 'Third', category: 'Policy', tags: [], intent: 'x', details: '', expected: 'y' },
] };
const suiteModel = new MockLanguageModelV3({ doGenerate: async (o: { prompt: unknown }) => { seen = JSON.stringify(o.prompt); return { content: [{ type: 'text', text: JSON.stringify(suiteOut) }], finishReason: 'stop', usage: { inputTokens: 1, outputTokens: 1, totalTokens: 2 }, warnings: [] } as never; } });
const sd = await designSuite(suiteModel, { description: 'damaged orders', count: 2, agentName: 'Express', agentConfig: { model: { messages: [{ role: 'system', content: 'REFUNDS ONLY WITHIN 30 DAYS' }] } } });
assert.equal(sd.cases.length, 1);                       // 2 requested, 1 incomplete dropped
assert.equal(sd.cases[0].category, 'Edge case');         // unknown category snapped
assert.deepEqual(sd.cases[0].tags, ['refund', 'damage', 'x']);
assert.ok(seen.includes('REFUNDS ONLY WITHIN 30 DAYS'));  // target's own prompt was given to the model
console.log('suite draft check ok');

// Sheet: weights always sum to 100; no rubric / unknown metric dropped; bands ordered with a null tail; levels deduped.
assert.deepEqual(normaliseWeights([1, 1, 1]), [34, 33, 33]);
assert.deepEqual(normaliseWeights([0, 0]), [50, 50]);
assert.equal(normaliseWeights([30, 30, 30, 5]).reduce((a, b) => a + b), 100);
const sheetOut = { sheetName: 'Support', criteria: [
  { name: 'Latency', category: 'Latency', scope: 'call', kind: 'measured', weight: 20, rollup: '', metric: 'latency_p50', bands: [{ level: 0, below: null }, { level: 2, below: 1200 }, { level: 1, below: 2500 }], levels: [] },
  { name: 'Policy', category: 'Outcome', scope: 'case', kind: 'judged', weight: 50, rollup: '', metric: '', bands: [], levels: [{ level: 1, label: 'Pass', description: 'Follows policy' }, { level: 0, label: 'Fail', description: 'Breaks it' }, { level: 1, label: 'Dup', description: '' }] },
  { name: 'Made-up metric', category: 'Speech', scope: 'call', kind: 'measured', weight: 20, rollup: '', metric: 'vibes', bands: [{ level: 1, below: 5 }, { level: 0, below: null }], levels: [] },
  { name: 'One level', category: 'Behaviour', scope: 'turn', kind: 'judged', weight: 10, rollup: '', metric: '', bands: [], levels: [{ level: 1, label: 'Ok', description: '' }] },
] };
const sheetModel = new MockLanguageModelV3({ doGenerate: async () => ({ content: [{ type: 'text', text: JSON.stringify(sheetOut) }], finishReason: 'stop', usage: { inputTokens: 1, outputTokens: 1, totalTokens: 2 }, warnings: [] }) as never });
const sh = await designSheet(sheetModel, { description: 'support line' });
assert.deepEqual(sh.criteria.map((c) => c.name), ['Latency', 'Policy']);
assert.equal(sh.criteria.reduce((a, c) => a + c.weight, 0), 100);
assert.deepEqual((sh.criteria[0] as { bands: unknown }).bands, [{ level: 2, below: 1200 }, { level: 1, below: 2500 }, { level: 0, below: null }]);
assert.deepEqual((sh.criteria[1] as { levels: { label: string }[] }).levels.map((l) => l.label), ['Fail', 'Pass']);
console.log('sheet draft check ok');
