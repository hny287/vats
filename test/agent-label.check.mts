// Self-check: voice and model settings are shown as text, whether a label (testers made in VATS) or a platform's own
// setting object (imported agents; rendering the object crashed the Agents page). Run: pnpm tsx --conditions=react-server --env-file=.env test/agent-label.check.mts
import assert from 'node:assert/strict';
import { settingLabel } from '../lib/server/repo';
assert.equal(settingLabel('Vapi · Elliot'), 'Vapi · Elliot');
assert.equal(settingLabel({ voiceId: 'wPZU8v1TgihzaR9aQ8Wj', provider: '11labs' }), '11labs · wPZU8v1TgihzaR9aQ8Wj');
assert.equal(settingLabel({ provider: 'openai', model: 'gpt-4o', messages: [] }), 'openai · gpt-4o');
assert.equal(settingLabel({ provider: 'vapi' }), 'vapi');
assert.equal(settingLabel(undefined), undefined);
assert.equal(settingLabel({ foo: 1 }), undefined);
console.log('agent label check ok');
process.exit(0);
