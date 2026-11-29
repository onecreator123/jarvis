import type { Fees } from "./types.ts";

const round2 = (x: number) => Math.round(x * 100) / 100;

/** Median of positive prices after removing outliers outside 1.5 × IQR (filter only from 4 values on). */
export function robustMedian(prices: number[]): { median: number | null; n: number } {
  let s = prices.filter((p) => Number.isFinite(p) && p > 0).sort((a, b) => a - b);
  if (s.length >= 4) {
    const q1 = s[Math.floor(s.length * 0.25)];
    const q3 = s[Math.floor(s.length * 0.75)];
    const iqr = q3 - q1;
    s = s.filter((p) => p >= q1 - 1.5 * iqr && p <= q3 + 1.5 * iqr);
  }
  if (s.length === 0) return { median: null, n: 0 };
  const mid = Math.floor(s.length / 2);
  const median = s.length % 2 ? s[mid] : (s[mid - 1] + s[mid]) / 2;
  return { median, n: s.length };
}

/** Margin after buyer fees, shipping and selling fees. */
export function computeMargin(a: {
  buyPrice: number;
  shippingBuy: number;
  marketValue: number;
  fees: Fees;
}): { marginEur: number; marginPct: number } {
  const cost = a.buyPrice + a.fees.buyerFee + a.buyPrice * a.fees.buyerFeePct + a.shippingBuy;
  const revenue = a.marketValue - a.marketValue * a.fees.sellFeePct - a.fees.shippingSell;
  const marginEur = round2(revenue - cost);
  return { marginEur, marginPct: cost > 0 ? round2(marginEur / cost) : 0 };
}
