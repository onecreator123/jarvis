/**
 * How fast a kind of garment sells. eBay gives no sold data for free, so Jarvis follows a few listings per run
 * and asks eBay after SELL_WINDOW_DAYS whether they are still online. Gone = (almost always) sold.
 */
export const SELL_WINDOW_DAYS = 4;

/** Below this many followed listings the rate is a guess, so it counts as unknown. */
export const MIN_SAMPLES = 5;

/** A rate this high (half gone within the window) already gets the full speed points. */
const FAST_RATE = 0.5;

export interface SellSample {
  kind: string | null;
  sold: boolean;
}

/** Share of followed listings gone within the window, per kind of garment (only kinds with enough samples). */
export function sellRates(samples: SellSample[]): Map<string, number> {
  const counts = new Map<string, { sold: number; n: number }>();
  for (const s of samples) {
    if (!s.kind) continue;
    const c = counts.get(s.kind) ?? { sold: 0, n: 0 };
    c.n++;
    if (s.sold) c.sold++;
    counts.set(s.kind, c);
  }
  const rates = new Map<string, number>();
  for (const [kind, c] of counts) if (c.n >= MIN_SAMPLES) rates.set(kind, Math.round((c.sold / c.n) * 100) / 100);
  return rates;
}

/** 0–1 for the score: unknown is neutral (0.5), FAST_RATE or more is 1. */
export function velocityScore(rate: number | null): number {
  return rate === null ? 0.5 : Math.min(1, rate / FAST_RATE);
}
