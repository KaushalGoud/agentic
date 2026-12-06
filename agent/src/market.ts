import { DEFAULT_GUARDIANS, quoteForGuardian, QuoteInput } from "./policy.js";

export function collectQuotes(input: QuoteInput) {
  return DEFAULT_GUARDIANS.map((g) => quoteForGuardian(g, input));
}

export function rankQuotes(input: QuoteInput) {
  const quotes = collectQuotes(input);
  const acceptable = quotes.filter((q) => q.buyable && q.capOk && q.bondOk);
  const rejected = quotes.filter((q) => !q.buyable || !q.capOk || !q.bondOk);
  acceptable.sort((a, b) => {
    if (a.premiumUsdc !== b.premiumUsdc) return a.premiumUsdc - b.premiumUsdc;
    if (a.coverageDropBps !== b.coverageDropBps) return b.coverageDropBps - a.coverageDropBps;
    return a.deadlineSec - b.deadlineSec;
  });
  return { selected: acceptable[0] ?? null, acceptable, rejected, all: quotes };
}
