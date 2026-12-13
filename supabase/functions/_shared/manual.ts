import { computeMargin, robustMedian } from "./pricing.ts";
import { detectWarnings, scoreDeal } from "./scoring.ts";
import { itemKind } from "./kind.ts";
import { velocityScore } from "./velocity.ts";
import type { Comp, NormalizedListing, Settings } from "./types.ts";

const VINTED_HOST = /^(www\.)?vinted\.[a-z]{2,3}(\.[a-z]{2})?$/i;

/** Finds a Vinted item link (also inside shared text) and returns its id and a clean link. */
export function parseVintedUrl(raw: string): { externalId: string; url: string } | null {
  const m = raw.match(/(?:https?:\/\/)?[^\s/]*vinted\.[^\s/]+\/[^\s]*/i);
  if (!m) return null;
  let u: URL;
  try {
    u = new URL(m[0].startsWith("http") ? m[0] : `https://${m[0]}`);
  } catch {
    return null;
  }
  if (!VINTED_HOST.test(u.hostname)) return null;
  const id = u.pathname.match(/^\/items\/(\d+)/)?.[1];
  if (!id) return null;
  const host = u.hostname.toLowerCase().replace(/^www\./, "");
  return { externalId: id, url: `https://www.${host}/items/${id}` };
}

export interface ManualCheck {
  marketValue: number | null;
  compsCount: number;
  marginEur: number | null;
  marginPct: number | null;
  score: number | null;
  confidence: number;
  warnings: string[];
  /** Share of this kind gone within a few days, null while unknown. */
  sellRate: number | null;
  /** Meets the same thresholds as automatically found deals. */
  worthIt: boolean;
}

/** Rates one listing Toni found himself, always returning the numbers so he sees why it is (not) worth it. */
export function checkListing(a: {
  listing: NormalizedListing;
  comps: Comp[];
  sellRates?: Map<string, number>;
  /** Sell rate that earns full speed points (see velocity.ts fastRate). */
  fastRate?: number;
  settings: Settings;
  now: Date;
}): ManualCheck {
  // Same kind of garment when there are enough of those, otherwise the whole search (flagged as uncertain).
  const kind = itemKind(a.listing.title);
  const same = a.comps.filter((c) => kind !== null && c.kind === kind);
  const mixed = same.length < 3;
  const sellRate = kind === null ? null : a.sellRates?.get(kind) ?? null;
  const prices = (mixed ? a.comps : same).map((c) => c.price);
  const { median: marketValue, n: compsCount } = robustMedian(prices);
  if (marketValue === null) {
    return {
      marketValue: null, compsCount, marginEur: null, marginPct: null, score: null, confidence: 0, warnings: [],
      sellRate, worthIt: false,
    };
  }
  const l = a.listing;
  const { marginEur, marginPct } = computeMargin({
    buyPrice: l.price,
    shippingBuy: l.shipping ?? a.settings.defaultShippingBuy,
    marketValue,
    fees: a.settings.fees[l.platform],
  });
  const warnings = detectWarnings({
    title: l.title, price: l.price, marketValue, compsCount, sellerFeedbackCount: l.sellerFeedbackCount,
  });
  if (mixed && !warnings.includes("Marktwert unsicher")) warnings.push("Marktwert unsicher");
  const ageMinutes = l.listedAt ? Math.max(0, (a.now.getTime() - Date.parse(l.listedAt)) / 60000) : 0;
  const { score, confidence } = scoreDeal({
    marginEur, marginPct, compsCount, velocity: velocityScore(sellRate, a.fastRate), ageMinutes, warnings,
  });
  return {
    marketValue, compsCount, marginEur, marginPct, score, confidence, warnings, sellRate,
    worthIt: marginEur >= a.settings.minMarginEur && score >= a.settings.minScore,
  };
}
