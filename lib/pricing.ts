/**
 * US dollars per million tokens (input, output), list prices. A model with no match has tokens but no cost.
 * ponytail: a hand-kept table; move to Scorer models (a price per config) if people need their own rates.
 */
export const PRICE: [RegExp, number, number][] = [
  [/haiku/, 1, 5], [/sonnet/, 3, 15], [/opus/, 5, 25], [/fable/, 15, 75],
  [/gpt-4\.1-mini|gpt-4o-mini/, 0.4, 1.6], [/gpt-4\.1|gpt-4o/, 2, 8], [/gpt-5.*mini/, 0.25, 2], [/gpt-5/, 1.25, 10],
  [/gemini.*flash/, 0.3, 2.5], [/gemini.*pro/, 1.25, 10],
];
export function tokenCost(model: string, inTok: number, outTok: number): number | null {
  const p = PRICE.find(([re]) => re.test(model.toLowerCase()));
  return p ? (inTok * p[1] + outTok * p[2]) / 1e6 : null;
}
