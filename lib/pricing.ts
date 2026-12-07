/**
 * US dollars per million tokens (input, output), list prices. A model with no match has tokens but no cost.
 * Your own rates (Settings → Cost) win over this table: see `priceFor`.
 */
export const PRICE: [RegExp, number, number][] = [
  [/haiku/, 1, 5], [/sonnet/, 3, 15], [/opus/, 5, 25], [/fable/, 15, 75],
  [/gpt-4\.1-mini|gpt-4o-mini/, 0.4, 1.6], [/gpt-4\.1|gpt-4o/, 2, 8], [/gpt-5.*mini/, 0.25, 2], [/gpt-5/, 1.25, 10],
  [/gemini.*flash/, 0.3, 2.5], [/gemini.*pro/, 1.25, 10],
];
export type Rates = Record<string, { inPerM?: number; outPerM?: number; perMin?: number }>;

/** Your rate for a model or platform: the longest name in `rates` that the given name contains ("gpt-4.1" matches "gpt-4.1-2025-04-14"). */
export function priceFor(name: string, rates: Rates = {}) {
  const n = name.toLowerCase();
  const key = Object.keys(rates).filter((k) => n.includes(k)).sort((a, b) => b.length - a.length)[0];
  return key ? rates[key] : undefined;
}

export function tokenCost(model: string, inTok: number, outTok: number, rates: Rates = {}): number | null {
  const own = priceFor(model, rates);
  if (own?.inPerM !== undefined || own?.outPerM !== undefined) return (inTok * (own.inPerM ?? 0) + outTok * (own.outPerM ?? 0)) / 1e6;
  const p = PRICE.find(([re]) => re.test(model.toLowerCase()));
  return p ? (inTok * p[1] + outTok * p[2]) / 1e6 : null;
}
