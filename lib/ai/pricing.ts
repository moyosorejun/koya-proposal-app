// Estimated cost of a Claude call, for ai_calls.cost_usd and the usage panel (A11).
// Prices checked on https://platform.claude.com/docs/en/about-claude/pricing on 29 Dec 2026
// (USD per million tokens). Never guessed from memory (03). Update here if prices change.

export const DEFAULT_MODEL = "claude-sonnet-5-6"; // D30: current Sonnet on 29 Dec 2026

type Rates = { input: number; output: number; cacheRead: number; cacheWrite5m: number };

export const PRICES: Record<string, Rates> = {
  "claude-sonnet-5-6": { input: 2, output: 10, cacheRead: 0.1, cacheWrite5m: 2.5 },
  "claude-sonnet-5-5": { input: 2, output: 10, cacheRead: 0.1, cacheWrite5m: 2.5 },
  "claude-sonnet-5": { input: 2, output: 10, cacheRead: 0.2, cacheWrite5m: 2.5 },
  "claude-sonnet-4-6": { input: 3, output: 15, cacheRead: 0.3, cacheWrite5m: 3.75 },
  "claude-opus-5-6": { input: 4, output: 20, cacheRead: 0.2, cacheWrite5m: 5 },
  "claude-opus-5-5": { input: 4, output: 20, cacheRead: 0.2, cacheWrite5m: 5 },
  "claude-haiku-5-5": { input: 0.1, output: 0.5, cacheRead: 0.01, cacheWrite5m: 0.125 },
};

/** A model missing from the table is costed at the most expensive rate listed, so the estimate never runs low. */
const FALLBACK: Rates = { input: 4, output: 20, cacheRead: 0.2, cacheWrite5m: 5 };

export type Usage = {
  input_tokens: number;
  output_tokens: number; // includes thinking tokens, which are billed as output
  cache_read_input_tokens?: number | null;
  cache_creation_input_tokens?: number | null;
};

export function ratesFor(model: string): { rates: Rates; known: boolean } {
  const rates = PRICES[model];
  return rates ? { rates, known: true } : { rates: FALLBACK, known: false };
}

/** Cost in USD, rounded to 6 decimals (the ai_calls.cost_usd column). */
export function estimateCost(model: string, usage: Usage): number {
  const { rates } = ratesFor(model);
  const perToken = (perMillion: number) => perMillion / 1_000_000;
  const cost =
    usage.input_tokens * perToken(rates.input) +
    usage.output_tokens * perToken(rates.output) +
    (usage.cache_read_input_tokens ?? 0) * perToken(rates.cacheRead) +
    (usage.cache_creation_input_tokens ?? 0) * perToken(rates.cacheWrite5m);
  return Math.round(cost * 1e6) / 1e6;
}
