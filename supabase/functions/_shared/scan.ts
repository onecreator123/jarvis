import { evaluateListings } from "./evaluate.ts";
import type { DealResult, NormalizedListing, Settings } from "./types.ts";

export interface SearchRow {
  id: string;
  query: string;
  maxPrice: number | null;
}

/** Database access used by a scan; implemented with Supabase in scan/index.ts. */
export interface ScanStore {
  activeSearches(): Promise<SearchRow[]>;
  loadSettings(): Promise<Settings>;
  knownExternalIds(searchId: string): Promise<Set<string>>;
  insertObservations(searchId: string, listings: NormalizedListing[]): Promise<void>;
  /** Prices observed for this search in the last 14 days. */
  observedPrices(searchId: string, now: Date): Promise<number[]>;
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

const msg = (e: unknown) => (e instanceof Error ? e.message : String(e));

export async function runScan(store: ScanStore, src: ScanSources, now: Date): Promise<ScanResult> {
  const settings = await store.loadSettings();
  const searches = await store.activeSearches();
  const r: ScanResult = { searches: searches.length, listings: 0, deals: 0, notified: 0, errors: [] };

  for (const s of searches) {
    try {
      const listings = await src.search(s.query, s.maxPrice);
      r.listings += listings.length;
      const known = await store.knownExternalIds(s.id);
      // One observation per listing, so long-running listings do not dominate the market value.
      await store.insertObservations(s.id, listings.filter((l) => !known.has(l.externalId)));
      const observedPrices = await store.observedPrices(s.id, now);
      const deals = evaluateListings({ listings, observedPrices, knownExternalIds: known, settings, now });
      const ids = await store.upsertListings(s.id, listings, now);
      for (const d of deals) {
        const listingId = ids.get(d.listing.externalId);
        if (!listingId) continue;
        try {
          const det = await src.detail(d.listing.externalId);
          if (det.imageUrls.length) d.listing.imageUrls = det.imageUrls;
          await store.updateListingDetail(listingId, det.description, d.listing.imageUrls);
        } catch (e) {
          r.errors.push(`detail ${d.listing.externalId}: ${msg(e)}`);
        }
        if (await store.insertDeal(listingId, d)) r.deals++;
      }
    } catch (e) {
      r.errors.push(`${s.id}: ${msg(e)}`);
    }
  }

  for (const p of await store.pendingNotifications(settings.notifyScore)) {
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
