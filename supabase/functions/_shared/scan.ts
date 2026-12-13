import { evaluateListings } from "./evaluate.ts";
import { itemKind } from "./kind.ts";
import { fastRate, SELL_WINDOW_DAYS, sellRates, type SellSample } from "./velocity.ts";
import type { Comp, DealResult, NormalizedListing, Settings } from "./types.ts";

export interface SearchRow {
  id: string;
  query: string;
  maxPrice: number | null;
}

/** Database access used by a scan; implemented with Supabase in scan/index.ts. */
export interface ScanStore {
  activeSearches(): Promise<SearchRow[]>;
  loadSettings(): Promise<Settings>;
  /** Which of these listings Jarvis has seen before, in any search. */
  knownExternalIds(externalIds: string[]): Promise<Set<string>>;
  /** Mark listings seen again so the daily cleanup keeps listings that are still online. */
  touchListings(externalIds: string[], now: Date): Promise<void>;
  /** One row per new listing; `tracked` ones are followed to measure how fast they sell. */
  insertObservations(searchId: string, listings: NormalizedListing[], tracked: Set<string>): Promise<void>;
  /** Prices observed for this search in the last 14 days. */
  observedPrices(searchId: string, now: Date): Promise<Comp[]>;
  /** Results of followed listings of this search (kind, gone within the window or not). */
  sellSamples(searchId: string): Promise<SellSample[]>;
  /** Results of followed listings of all searches, newest first (at most a few thousand). */
  allSellSamples(): Promise<SellSample[]>;
  /** Followed listings first seen before `before` and not checked yet, oldest first. */
  dueChecks(before: Date, limit: number): Promise<{ id: string; externalId: string }[]>;
  /** sold null = eBay could not tell; the sample is then left out. */
  recordCheck(id: string, sold: boolean | null, now: Date): Promise<void>;
  /** Returns externalId → listing row id. */
  upsertListings(searchId: string, listings: NormalizedListing[], now: Date): Promise<Map<string, string>>;
  updateListingDetail(listingId: string, description: string | null, imageUrls: string[]): Promise<void>;
  /** Returns the new deal id, or null when the listing already has a deal. */
  insertDeal(listingId: string, deal: DealResult): Promise<string | null>;
  pendingNotifications(minScore: number): Promise<{ dealId: string; deal: DealResult }[]>;
  markNotified(dealId: string): Promise<void>;
}

export interface ScanSources {
  search(query: string, maxPrice: number | null): Promise<NormalizedListing[]>;
  detail(externalId: string): Promise<{ description: string | null; imageUrls: string[] }>;
  /** True when the listing is no longer online (sold or ended). */
  isGone(externalId: string): Promise<boolean>;
  notify(dealId: string, deal: DealResult): Promise<void>;
}

export interface ScanResult {
  searches: number;
  listings: number;
  deals: number;
  notified: number;
  checked: number;
  errors: string[];
}

/** Detail calls cost eBay quota and run time; the rest keep their summary data. */
export const MAX_DETAILS_PER_RUN = 10;

/**
 * Sell-speed checks per run. eBay allows 5,000 calls a day: 12 searches + 12 checks + up to 10 details,
 * 144 runs a day, stays below that.
 */
export const MAX_CHECKS_PER_RUN = 12;

/** Telegram messages per run, so a first scan or a bad search cannot flood the phone. */
export const MAX_NOTIFY_PER_RUN = 5;

const msg = (e: unknown) => (e instanceof Error ? e.message : String(e));

export async function runScan(store: ScanStore, src: ScanSources, now: Date): Promise<ScanResult> {
  const settings = await store.loadSettings();
  const searches = await store.activeSearches();
  const r: ScanResult = { searches: searches.length, listings: 0, deals: 0, notified: 0, checked: 0, errors: [] };

  // All searches together give the average speed that a kind must beat to gain score.
  const fast = fastRate(await store.allSellSamples());
  let details = 0;
  for (const s of searches) {
    try {
      // Search without the price cap so the market value sees the whole price range; the cap only filters deals.
      const listings = await src.search(s.query, null);
      r.listings += listings.length;
      const known = await store.knownExternalIds(listings.map((l) => l.externalId));
      const fresh = listings.filter((l) => !known.has(l.externalId));
      if (known.size) await store.touchListings([...known], now);
      // One observation per listing, so long-running listings do not dominate the market value.
      // Follow one new garment per search and run (the newest), to learn how fast this search sells.
      const follow = fresh.find((l) => itemKind(l.title) !== null);
      await store.insertObservations(s.id, fresh, new Set(follow ? [follow.externalId] : []));
      const comps = await store.observedPrices(s.id, now);
      const rates = sellRates(await store.sellSamples(s.id));
      const deals = evaluateListings({
        listings: fresh, comps, knownExternalIds: known, sellRates: rates, fastRate: fast, settings, now,
      })
        .filter((d) => s.maxPrice === null || d.listing.price <= s.maxPrice);
      const ids = await store.upsertListings(s.id, fresh, now);
      for (const d of deals) {
        const listingId = ids.get(d.listing.externalId);
        if (!listingId) continue;
        if (!(await store.insertDeal(listingId, d))) continue;
        r.deals++;
        if (details >= MAX_DETAILS_PER_RUN) continue;
        details++;
        try {
          const det = await src.detail(d.listing.externalId);
          await store.updateListingDetail(
            listingId,
            det.description,
            det.imageUrls.length ? det.imageUrls : d.listing.imageUrls,
          );
        } catch (e) {
          r.errors.push(`detail ${d.listing.externalId}: ${msg(e)}`);
        }
      }
    } catch (e) {
      r.errors.push(`${s.id}: ${msg(e)}`);
    }
  }

  // Listings followed SELL_WINDOW_DAYS ago: still online or gone?
  const due = await store.dueChecks(new Date(now.getTime() - SELL_WINDOW_DAYS * 864e5), MAX_CHECKS_PER_RUN);
  for (const c of due) {
    let sold: boolean | null = null;
    try {
      sold = await src.isGone(c.externalId);
    } catch (e) {
      r.errors.push(`check ${c.externalId}: ${msg(e)}`);
    }
    try {
      await store.recordCheck(c.id, sold, now);
      r.checked++;
    } catch (e) {
      r.errors.push(`record ${c.externalId}: ${msg(e)}`);
    }
  }

  for (const p of await store.pendingNotifications(settings.notifyScore)) {
    // Deals with a warning stay in the app but do not ping the phone.
    if (p.deal.warnings.length) {
      await store.markNotified(p.dealId);
      continue;
    }
    if (r.notified >= MAX_NOTIFY_PER_RUN) break;
    try {
      await src.notify(p.dealId, p.deal);
      await store.markNotified(p.dealId);
      r.notified++;
    } catch (e) {
      r.errors.push(`notify ${p.dealId}: ${msg(e)}`);
    }
  }
  return r;
}
