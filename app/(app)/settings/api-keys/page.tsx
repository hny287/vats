import { ApiKeysPanel } from '@/components/vats/settings-forms';
import { requirePage } from '@/lib/server/auth';
import { getSettings, listAgents, listSheets, listSuites } from '@/lib/server/repo';

export const metadata = { title: 'API keys · Settings · VATS' };

export default async function ApiKeysPage() {
  await requirePage('apiKey', 'manage');
  const [s, agents, suites, sheets] = await Promise.all([getSettings(), listAgents(), listSuites(), listSheets()]);
  const example = { tester: agents.find((a) => a.role === 'tester')?.name ?? 'My tester', target: agents.find((a) => a.role === 'target')?.name ?? 'My target', suite: suites[0]?.name ?? 'My suite', sheet: sheets[0]?.name ?? 'My sheet' };
  return <ApiKeysPanel keys={s.keys} publicUrl={process.env.PUBLIC_URL ?? 'http://localhost:3200'} example={example} />;
}
