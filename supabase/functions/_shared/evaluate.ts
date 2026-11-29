import { computeMargin, robustMedian } from "./pricing.ts";
import { detectWarnings, scoreDeal } from "./scoring.ts";
import type { DealResult, NormalizedListing, Settings } from "./types.ts";

/** Phase 1: sell-through speed is not measured yet. */
const DEFAULT_VELOCITY = 0.5;

export function evaluateListings(a: {
  listings: NormalizedListing[];
  observedPrices: number[];
  knownExternalIds: Set<string>;
  settings: Settings;
  now: Date;
}): DealResult[] {
  const { median: marketValue, n: compsCount } = robustMedian(a.observedPrices);
  if (marketValue === null) return [];
  const deals: DealResult[] = [];
  for (const listing of a.listings) {
    if (a.knownExternalIds.has(listing.externalId)) continue;
    const { marginEur, marginPct } = computeMargin({
      buyPrice: listing.price,
      shippingBuy: listing.shipping ?? a.settings.defaultShippingBuy,
      marketValue,
      fees: a.settings.fees[listing.platform],
    });
    const warnings = detectWarnings({
      title: listing.title,
      price: listing.price,
      marketValue,
      compsCount,
      sellerFeedbackCount: listing.sellerFeedbackCount,
    });
    const ageMinutes = listing.listedAt ? Math.max(0, (a.now.getTime() - Date.parse(listing.listedAt)) / 60000) : 0;
    const { score, confidence } = scoreDeal({
      marginEur,
      marginPct,
      compsCount,
      velocity: DEFAULT_VELOCITY,
      ageMinutes,
      warnings,
    });
    if (marginEur >= a.settings.minMarginEur && score >= a.settings.minScore) {
      deals.push({ listing, marketValue, marginEur, marginPct, score, compsCount, confidence, warnings });
    }
  }
  return deals.sort((x, y) => y.score - x.score);
}
