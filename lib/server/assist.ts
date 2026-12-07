'use server';

import { requirePermission } from '@/lib/server/auth';
import { db } from '@/lib/server/db';
import { buildModel, pickLlm } from '@/lib/server/llm';
import { designSheet, designSuite, designTester, type TesterDraft } from '@/lib/server/assist-core';

export async function draftTester(input: { description: string; platform: string }): Promise<{ ok: true; draft: TesterDraft; model: string } | { ok: false; error: string }> {
  try {
    await requirePermission('ai', 'draft'); // drafts spend tokens on the scorer LLM
    const description = String(input.description ?? '').trim();
    if (description.length < 10) throw new Error('Describe the caller in a sentence or two.');
    if (description.length > 2000) throw new Error('Keep the description under 2,000 characters.');
    const pick = await pickLlm();
    if (!pick) throw new Error('No LLM is configured. Add one on Scorer models to use AI assist.');
    return { ok: true, model: `${pick.provider} · ${pick.model}`, draft: await designTester(buildModel(pick), description, input.platform) };
  } catch (e) {
    return { ok: false, error: (e as Error).message.slice(0, 300) };
  }
}

export async function draftSuite(input: { description: string; count?: number; targetId?: string; existing?: string[] }): Promise<{ ok: true; data: Awaited<ReturnType<typeof designSuite>>; model: string } | { ok: false; error: string }> {
  try {
    await requirePermission('ai', 'draft'); // drafts spend tokens on the scorer LLM
    const description = String(input.description ?? '').trim();
    if (description.length < 10) throw new Error('Describe what the suite should test in a sentence or two.');
    if (description.length > 4000) throw new Error('Keep the description under 4,000 characters.');
    const count = Math.min(20, Math.max(1, Math.round(Number(input.count) || 6)));
    const target = input.targetId ? await db.selectFrom('agents').select(['name', 'config']).where('id', '=', String(input.targetId)).where('role', '=', 'target').executeTakeFirst() : undefined;
    if (input.targetId && !target) throw new Error('That target agent was not found.');
    const pick = await pickLlm();
    if (!pick) throw new Error('No LLM is configured. Add one on Scorer models to use AI assist.');
    const data = await designSuite(buildModel(pick), { description, count, agentName: target?.name, agentConfig: target ? (target.config as Record<string, unknown>) : undefined, existing: (input.existing ?? []).map(String).slice(0, 200) });
    if (!data.cases.length) throw new Error('The model returned no usable cases. Try a more specific description.');
    return { ok: true, data, model: `${pick.provider} · ${pick.model}` };
  } catch (e) {
    return { ok: false, error: (e as Error).message.slice(0, 300) };
  }
}

export async function draftSheet(input: { description: string; targetId?: string }): Promise<{ ok: true; data: Awaited<ReturnType<typeof designSheet>>; model: string } | { ok: false; error: string }> {
  try {
    await requirePermission('ai', 'draft'); // drafts spend tokens on the scorer LLM
    const description = String(input.description ?? '').trim();
    if (description.length < 10) throw new Error('Describe what the sheet should score in a sentence or two.');
    if (description.length > 4000) throw new Error('Keep the description under 4,000 characters.');
    const target = input.targetId ? await db.selectFrom('agents').select(['name', 'config']).where('id', '=', String(input.targetId)).where('role', '=', 'target').executeTakeFirst() : undefined;
    if (input.targetId && !target) throw new Error('That target agent was not found.');
    const pick = await pickLlm();
    if (!pick) throw new Error('No LLM is configured. Add one on Scorer models to use AI assist.');
    const data = await designSheet(buildModel(pick), { description, agentName: target?.name, agentConfig: target ? (target.config as Record<string, unknown>) : undefined });
    if (!data.criteria.length) throw new Error('The model returned no criteria with a valid rubric. Try a more specific description.');
    return { ok: true, data, model: `${pick.provider} · ${pick.model}` };
  } catch (e) {
    return { ok: false, error: (e as Error).message.slice(0, 300) };
  }
}
