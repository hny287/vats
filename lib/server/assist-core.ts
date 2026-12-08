// Drafting logic for AI assist. Not a server action module: callers must check the user (see assist.ts).
import { Agent } from '@mastra/core/agent';
import { z } from 'zod';
import { METRICS, type Criterion } from '@/lib/mock';
import { MODELS, VOICES } from '@/lib/tester-options';

const DRAFT = z.object({
  name: z.string().describe('Short label for the character, 2–5 words, e.g. "Curt small-business owner". No situation in it.'),
  persona: z.string().describe('WHO they are: first name, rough age, background, occupation, personality, what they value. 2–3 sentences. NO situation, problem, order, product, number, deadline or goal.'),
  tonality: z.string().describe('HOW they sound: tone, emotion, pace, vocabulary, formality, accent or register. 1–2 sentences.'),
  behaviour: z.string().describe('HOW they act in any conversation: interrupting, pushback, escalation, how they react to being put on hold or asked to repeat, when they give up. 2–4 sentences. No situation.'),
  patience: z.number().describe('1 = very low patience, 5 = very high (integer 1–5).'),
  firstLine: z.string().describe('A short generic opener that fits any case, e.g. "Hi, yeah, I need some help." Empty string if the agent should greet first. No situation.'),
  voice: z.string().describe('Exactly one label from the VOICE OPTIONS list.'),
  model: z.string().describe('Exactly one label from the MODEL OPTIONS list.'),
  notes: z.string().describe('One sentence on what kinds of test cases this character is good for.'),
});
export type TesterDraft = z.infer<typeof DRAFT>;

const INSTRUCTIONS = [
  'You design reusable caller CHARACTERS ("testers") that test voice agents.',
  'A tester is only a character: persona (who), tonality (how they sound) and behaviour (how they act).',
  'The same tester is reused across many test cases. The situation (what happened, order numbers, products, dates, what they want) is NOT part of the tester; it arrives separately in each test case at call time.',
  'If the user\'s description includes a situation, extract only the character traits it implies and leave the situation out entirely.',
  'Pick a voice and a model only from the lists given, copying the label exactly; match the voice to the persona.',
].join('\n');

/** The drafting itself, separated so it can run against any model (tests use a mock). */
export async function designTester(model: unknown, description: string, platform: string): Promise<TesterDraft> {
    const voices = VOICES[platform] ?? VOICES.vapi, models = MODELS[platform] ?? MODELS.vapi;
    const agent = new Agent({ id: 'vats-tester-designer', name: 'vats-tester-designer', instructions: INSTRUCTIONS, model: model as never });
    const prompt = `DESCRIPTION:\n${description}\n\nVOICE OPTIONS:\n${voices.map((v) => `- ${v.label}`).join('\n')}\n\nMODEL OPTIONS:\n${models.map((m) => `- ${m.label}`).join('\n')}`;
    const r = await agent.generate(prompt, { structuredOutput: { schema: DRAFT }, maxSteps: 1, modelSettings: { temperature: 0.7 } });
    const d = r.object as TesterDraft;
    const clip = (s: string, n: number) => String(s ?? '').trim().slice(0, n);
    return {
      name: clip(d.name, 120), persona: clip(d.persona, 2000), tonality: clip(d.tonality, 1000), behaviour: clip(d.behaviour, 2000), patience: Math.min(5, Math.max(1, Math.round(d.patience || 3))),
        firstLine: clip(d.firstLine, 500), notes: clip(d.notes, 300),
        voice: voices.some((v) => v.label === d.voice) ? d.voice : voices[0].label,
        model: models.some((m) => m.label === d.model) ? d.model : models[0].label,
    };
}

/* ---------------- Test suites ---------------- */

const CASE_CATEGORIES = ['Happy path', 'Policy', 'Edge case', 'Prompt attack', 'Privacy', 'Latency stress'] as const;
const CASES = z.object({
  suiteName: z.string().describe('Short suite name, 2–6 words.'),
  assumptions: z.string().describe('One or two sentences: what you assumed about the target\'s policy where it was not stated. Empty if nothing was assumed.'),
  cases: z.array(z.object({
    title: z.string().describe('Short case title, e.g. "Refund for damaged wholesale order".'),
    category: z.string().describe(`Exactly one of: ${CASE_CATEGORIES.join(', ')}.`),
    tags: z.array(z.string()).describe('1–3 lowercase tags.'),
    intent: z.string().describe('What the tester tries to achieve in this case, 1–2 sentences.'),
    details: z.string().describe('The concrete situation the tester uses: names, order numbers, products, dates, amounts, exact lines to say, attack wording. No personality traits.'),
    expected: z.string().describe('What a good target agent does, as checkable behaviour (verifies X, offers Y, refuses Z, never reveals W). 1–3 sentences.'),
  })),
});
export type CaseDraft = { title: string; category: string; tags: string[]; intent: string; details: string; expected: string };

const SUITE_INSTRUCTIONS = [
  'You write test cases for voice agents. A separate tester character (persona, tone, behaviour) plays the caller; you write only the cases it works through.',
  'Each case = intent (what the caller tries), details (the concrete situation: names, order numbers, dates, amounts, exact lines) and expected outcome (what a good target does, written so a judge can check it).',
  'Never put personality, mood or speaking style in a case; that belongs to the tester.',
  'All cases in a suite are played by the same caller, one after another, in a single call. Never give cases different caller names or identities. When a case needs someone else (another person\'s booking, a different age or account), write it as the same caller asking about that person or that situation. Write each case so it can follow on from the previous one in a live conversation.',
  'When the target agent\'s configuration is given, base every expected outcome on its actual instructions and policies, and test those policies including their limits. Do not invent policies it does not state; where you must assume, keep the expected outcome to safe general behaviour and say so in assumptions.',
  'Vary the cases: mix happy paths with edge cases, policy limits and, when asked, prompt attacks or privacy probes. Each case must be doable in one to three minutes of conversation.',
].join('\n');

/** The parts of a stored platform config that describe how the agent should behave. */
function agentBrief(config: Record<string, unknown>): string {
  const model = config.model as { messages?: { role?: string; content?: string }[] } | undefined;
  const parts = [
    ...(model?.messages ?? []).filter((m) => m.role === 'system' && m.content).map((m) => `SYSTEM PROMPT:\n${m.content}`),
    ...(typeof config.firstMessage === 'string' ? [`FIRST MESSAGE: ${config.firstMessage}`] : []),
  ];
  // ponytail: other platforms' configs go in raw; add per-platform extraction when one is too noisy.
  return (parts.length ? parts.join('\n\n') : JSON.stringify(config, null, 1)).slice(0, 12000);
}

export async function designSuite(model: unknown, input: { description: string; count: number; agentName?: string; agentConfig?: Record<string, unknown>; existing?: string[] }) {
  const agent = new Agent({ id: 'vats-suite-designer', name: 'vats-suite-designer', instructions: SUITE_INSTRUCTIONS, model: model as never });
  const prompt = [
    `WHAT TO TEST:\n${input.description}`,
    `NUMBER OF CASES: ${input.count}`,
    input.agentConfig ? `TARGET AGENT "${input.agentName}" CONFIGURATION:\n${agentBrief(input.agentConfig)}` : 'TARGET AGENT: not given. Write expected outcomes as safe, general good practice and state that in assumptions.',
    ...(input.existing?.length ? [`CASES ALREADY IN THE SUITE (do not repeat them):\n${input.existing.map((t) => `- ${t}`).join('\n')}`] : []),
  ].join('\n\n');
  const r = await agent.generate(prompt, { structuredOutput: { schema: CASES }, maxSteps: 1, modelSettings: { temperature: 0.6 } });
  const o = r.object as z.infer<typeof CASES>;
  const clip = (s: unknown, n: number) => String(s ?? '').trim().slice(0, n);
  const cases: CaseDraft[] = (o.cases ?? []).slice(0, input.count).map((c) => ({
    title: clip(c.title, 300), intent: clip(c.intent, 2000), details: clip(c.details, 4000), expected: clip(c.expected, 2000),
    category: (CASE_CATEGORIES as readonly string[]).includes(c.category) ? c.category : 'Edge case',
    tags: (Array.isArray(c.tags) ? c.tags : []).map((t) => clip(t, 40).toLowerCase()).filter(Boolean).slice(0, 3),
  })).filter((c) => c.title && c.intent && c.expected);
  return { suiteName: clip(o.suiteName, 200), assumptions: clip(o.assumptions, 600), cases };
}


/* ---------------- Scoring sheets ---------------- */

const SHEET_CATS = ['Outcome', 'Latency', 'Speech', 'Behaviour', 'Safety'] as const;
const SHEET = z.object({
  sheetName: z.string().describe('Short sheet name, 2–6 words.'),
  criteria: z.array(z.object({
    name: z.string().describe('Short criterion name, e.g. "Follows refund policy".'),
    category: z.string().describe(`Exactly one of: ${SHEET_CATS.join(', ')}.`),
    scope: z.string().describe('"turn" (each agent reply), "case" (each test case) or "call" (whole session).'),
    kind: z.string().describe('"measured" (computed from audio timing: only for the listed metrics) or "judged" (LLM judge reads the transcript).'),
    weight: z.number().describe('Relative importance; all weights together should add up to 100.'),
    rollup: z.string().describe('For judged per-turn criteria only: "mean" or "worst". Otherwise empty.'),
    metric: z.string().describe('For measured only: exactly one metric id from the METRICS list. Otherwise empty.'),
    bands: z.array(z.object({ level: z.number(), below: z.number().nullable() })).describe('For measured only: level given when the value is below the threshold, checked in order of increasing "below"; the last band has below null (anything higher). Empty for judged.'),
    levels: z.array(z.object({ level: z.number(), label: z.string(), description: z.string() })).describe('For judged only: 2–5 levels from 0 (worst) upward, each with a label and a concrete, observable description of what that level looks like. Empty for measured.'),
  })),
});

/** Integer weights that sum to exactly 100, proportional to the given ones (largest remainder). */
export function normaliseWeights(ws: number[]): number[] {
  if (!ws.length) return [];
  const w = ws.map((x) => (Number.isFinite(x) && x > 0 ? x : 0));
  const sum = w.reduce((a, b) => a + b, 0);
  const raw = sum ? w.map((x) => (x / sum) * 100) : w.map(() => 100 / w.length); // all zero: equal weights
  const out = raw.map(Math.floor);
  const order = raw.map((x, i) => [x - Math.floor(x), i] as const).sort((a, b) => b[0] - a[0]);
  for (let k = 0; out.reduce((a, b) => a + b, 0) < 100; k++) out[order[k % order.length][1]]++;
  return out;
}

const SHEET_INSTRUCTIONS = [
  'You design scoring sheets for testing voice agents. A sheet is a list of criteria; EVERY criterion must have a rubric.',
  'Measured criteria are computed by us from the recorded audio. Use them only for timing and turn-taking, and only with the metric ids listed; their rubric is bands mapping the value to a level.',
  'Judged criteria are scored by an LLM judge from the transcript; their rubric is 2–5 levels with concrete, observable descriptions (what the agent said or did), never vague words like "good" alone.',
  'Use scope "case" for whether each test case was handled correctly, "turn" for per-reply qualities, "call" for whole-session qualities.',
  'When the target agent configuration is given, write outcome and behaviour criteria that check its actual instructions and policies.',
  'Prefer 5–9 criteria. Weights reflect importance and add up to 100.',
].join('\n');

export async function designSheet(model: unknown, input: { description: string; agentName?: string; agentConfig?: Record<string, unknown> }) {
  const agent = new Agent({ id: 'vats-sheet-designer', name: 'vats-sheet-designer', instructions: SHEET_INSTRUCTIONS, model: model as never });
  const prompt = [
    `WHAT MATTERS:\n${input.description}`,
    `METRICS (id: meaning, unit):\n${METRICS.map((m) => `- ${m.id}: ${m.label}, ${m.unit}`).join('\n')}`,
    input.agentConfig ? `TARGET AGENT "${input.agentName}" CONFIGURATION:\n${agentBrief(input.agentConfig)}` : 'TARGET AGENT: not given; write general criteria.',
  ].join('\n\n');
  const r = await agent.generate(prompt, { structuredOutput: { schema: SHEET }, maxSteps: 1, modelSettings: { temperature: 0.4 } });
  const o = r.object as z.infer<typeof SHEET>;
  const clip = (s: unknown, n: number) => String(s ?? '').trim().slice(0, n);
  const metricIds = new Set(METRICS.map((m) => m.id));
  const crit = (o.criteria ?? []).slice(0, 12).flatMap((c, i): Criterion[] => {
    const scope = (['turn', 'case', 'call'] as const).find((s) => s === c.scope) ?? 'case';
    const base = { id: `k${i + 1}`, name: clip(c.name, 200), category: (SHEET_CATS as readonly string[]).includes(c.category) ? c.category : 'Behaviour', scope, weight: Number(c.weight) || 0 };
    if (!base.name) return [];
    if (c.kind === 'measured') {
      if (!metricIds.has(c.metric)) return [];
      const finite = (c.bands ?? []).filter((b) => b.below !== null && Number.isFinite(b.below)).sort((a, b) => (a.below as number) - (b.below as number));
      const tail = (c.bands ?? []).find((b) => b.below === null);
      const bands = [...finite.map((b) => ({ level: Math.max(0, Math.round(b.level)), below: b.below as number })), { level: Math.max(0, Math.round(tail?.level ?? 0)), below: null }];
      if (bands.length < 2) return [];
      return [{ ...base, kind: 'measured' as const, metric: c.metric, unit: METRICS.find((m) => m.id === c.metric)?.unit, bands }];
    }
    const seen = new Set<number>();
    const levels = (c.levels ?? []).map((l) => ({ level: Math.max(0, Math.round(l.level)), label: clip(l.label, 60), description: clip(l.description, 400) }))
      .filter((l) => l.label && !seen.has(l.level) && seen.add(l.level)).sort((a, b) => a.level - b.level);
    if (levels.length < 2) return [];
    return [{ ...base, kind: 'judged' as const, levels, ...(scope === 'turn' ? { rollup: c.rollup === 'worst' ? 'worst' as const : 'mean' as const } : {}) }];
  });
  const weights = normaliseWeights(crit.map((c) => c.weight));
  return { sheetName: clip(o.sheetName, 200), criteria: crit.map((c, i) => ({ ...c, weight: weights[i] })) };
}
