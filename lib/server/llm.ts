import { createAnthropic } from '@ai-sdk/anthropic';
import { createAzure } from '@ai-sdk/azure';
import { createOpenAI } from '@ai-sdk/openai';
import { createOpenAICompatible } from '@ai-sdk/openai-compatible';
import { db } from '@/lib/server/db';
import { unseal } from '@/lib/server/vault';

type ModelRow = { id: string; provider: string; model: string; credentials: unknown; enabled: boolean; name: string };

export function buildModel(m: Pick<ModelRow, 'provider' | 'model' | 'credentials'>) {
  const c = Object.fromEntries(Object.entries((m.credentials ?? {}) as Record<string, string>).map(([k, v]) => [k, unseal(v) ?? '']));
  const p = m.provider.toLowerCase();
  if (p.startsWith('anthropic')) return createAnthropic({ apiKey: c.apiKey, ...(c.baseURL ? { baseURL: c.baseURL } : {}) })(m.model);
  if (p.startsWith('azure')) return createAzure({ apiKey: c.apiKey, baseURL: `${(c.baseURL || '').replace(/\/+$/, '').replace(/\/openai$/, '')}/openai`, useDeploymentBasedUrls: true, apiVersion: c.apiVersion || '2024-10-21' }).chat(m.model);
  if (p === 'openai') return createOpenAI({ apiKey: c.apiKey, ...(c.baseURL ? { baseURL: c.baseURL } : {}) })(m.model);
  if (c.baseURL) return createOpenAICompatible({ name: p.replace(/\W+/g, '-'), baseURL: c.baseURL, apiKey: c.apiKey || undefined })(m.model);
  throw new Error(`${m.provider} needs a base URL to be used.`);
}

const usable = (m?: { enabled: boolean; credentials: unknown } | null) => !!m && m.enabled && Object.keys((m.credentials ?? {}) as object).length > 0;

/** The preferred LLM config if it can run, else the highest-priority enabled LLM that has a key. */
export async function pickLlm(preferredId?: string | null) {
  const chosen = preferredId ? await db.selectFrom('model_configs').selectAll().where('id', '=', preferredId).executeTakeFirst() : undefined;
  if (usable(chosen)) return chosen!;
  return (await db.selectFrom('model_configs').selectAll().where('kind', '=', 'llm').where('enabled', '=', true).orderBy('priority', 'desc').orderBy('created_at', 'desc').execute()).find(usable) ?? null;
}
