import { computeMargin, robustMedian } from "./pricing.ts";
import { detectWarnings, scoreDeal } from "./scoring.ts";
import { itemKind } from "./kind.ts";
import type { Comp, DealResult, NormalizedListing, Settings } from "./types.ts";

/** Phase 1: sell-through speed is not measured yet. */
const DEFAULT_VELOCITY = 0.5;

/** Below this many comps of the same kind the market value is a guess, so no deal is raised. */
export const MIN_COMPS = 5;

export function evaluateListings(a: {
  listings: NormalizedListing[];
  comps: Comp[];
  knownExternalIds: Set<string>;
  settings: Settings;
  now: Date;
}): DealResult[] {
  const byKind = new Map<string, number[]>();
  for (const c of a.comps) if (c.kind) byKind.set(c.kind, [...(byKind.get(c.kind) ?? []), c.price]);
  const deals: DealResult[] = [];
  for (const listing of a.listings) {
    if (a.knownExternalIds.has(listing.externalId)) continue;
    // Compare like with like: a brand search mixes T-shirts, jackets and things that are not clothing at all.
    const kind = itemKind(listing.title);
    if (!kind) continue;
    const { median: marketValue, n: compsCount } = robustMedian(byKind.get(kind) ?? []);
    if (marketValue === null || compsCount < MIN_COMPS) continue;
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
