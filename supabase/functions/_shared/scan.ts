import { evaluateListings } from "./evaluate.ts";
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
  insertObservations(searchId: string, listings: NormalizedListing[]): Promise<void>;
  /** Prices observed for this search in the last 14 days. */
  observedPrices(searchId: string, now: Date): Promise<Comp[]>;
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
  notify(dealId: string, deal: DealResult): Promise<void>;
}

export interface ScanResult {
  searches: number;
  listings: number;
  deals: number;
  notified: number;
  errors: string[];
}

/** Detail calls cost eBay quota and run time; the rest keep their summary data. */
export const MAX_DETAILS_PER_RUN = 15;

/** Telegram messages per run, so a first scan or a bad search cannot flood the phone. */
export const MAX_NOTIFY_PER_RUN = 5;

const msg = (e: unknown) => (e instanceof Error ? e.message : String(e));

export async function runScan(store: ScanStore, src: ScanSources, now: Date): Promise<ScanResult> {
  const settings = await store.loadSettings();
  const searches = await store.activeSearches();
  const r: ScanResult = { searches: searches.length, listings: 0, deals: 0, notified: 0, errors: [] };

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
      await store.insertObservations(s.id, fresh);
      const comps = await store.observedPrices(s.id, now);
      const deals = evaluateListings({ listings: fresh, comps, knownExternalIds: known, settings, now })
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
