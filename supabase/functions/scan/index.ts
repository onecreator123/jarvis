// Scheduled every 10 minutes by pg_cron (see migrations/20261129000002_cron.sql).
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { getAppToken, getItemDescription, isItemGone, searchItems } from "../_shared/ebay.ts";
import { runScan, type ScanStore, type SearchRow } from "../_shared/scan.ts";
import { formatDealMessage, sendDealMessage } from "../_shared/telegram.ts";
import { itemKind } from "../_shared/kind.ts";
import type { SellSample } from "../_shared/velocity.ts";
import type { Comp, DealResult, NormalizedListing, Platform, Settings } from "../_shared/types.ts";

const env = (k: string) => {
  const v = Deno.env.get(k);
  if (!v) throw new Error(`missing env ${k}`);
  return v;
};

function check<T>(r: { data: T; error: { message: string } | null }): T {
  if (r.error) throw new Error(r.error.message);
  return r.data;
}

// deno-lint-ignore no-explicit-any
type Row = any;

const toRow = (searchId: string, l: NormalizedListing, now: Date) => ({
  platform: l.platform,
  external_id: l.externalId,
  search_id: searchId,
  title: l.title,
  brand: l.brand,
  size: l.size,
  condition: l.condition,
  price: l.price,
  shipping: l.shipping,
  currency: l.currency,
  url: l.url,
  image_urls: l.imageUrls,
  seller_feedback_count: l.sellerFeedbackCount,
  listed_at: l.listedAt,
  seen_at: now.toISOString(),
});

const fromRow = (r: Row): NormalizedListing => ({
  platform: r.platform as Platform,
  externalId: r.external_id,
  title: r.title,
  brand: r.brand,
  size: r.size,
  condition: r.condition,
  price: Number(r.price),
  shipping: r.shipping === null ? null : Number(r.shipping),
  currency: r.currency,
  url: r.url,
  imageUrls: r.image_urls ?? [],
  listedAt: r.listed_at,
  sellerFeedbackCount: r.seller_feedback_count,
});

class SupabaseStore implements ScanStore {
  constructor(private db: SupabaseClient) {}

  async activeSearches(): Promise<SearchRow[]> {
    const rows = check(await this.db.from("searches").select("id, query, max_price").eq("active", true));
    return (rows as Row[]).map((r) => ({
      id: r.id,
      query: r.query,
      maxPrice: r.max_price === null ? null : Number(r.max_price),
    }));
  }

  async loadSettings(): Promise<Settings> {
    const rows = check(await this.db.from("settings").select("key, value")) as Row[];
    const v = Object.fromEntries(rows.map((r) => [r.key, r.value]));
    return {
      fees: v.fees,
      defaultShippingBuy: Number(v.default_shipping_buy),
      minMarginEur: Number(v.min_margin_eur),
      minScore: Number(v.min_score),
      notifyScore: Number(v.notify_score),
    };
  }

  async knownExternalIds(externalIds: string[]): Promise<Set<string>> {
    if (!externalIds.length) return new Set();
    const rows = check(
      await this.db.from("listings").select("external_id").eq("platform", "ebay").in("external_id", externalIds),
    ) as Row[];
    return new Set(rows.map((r) => r.external_id));
  }

  async touchListings(externalIds: string[], now: Date): Promise<void> {
    check(
      await this.db.from("listings").update({ seen_at: now.toISOString() }).eq("platform", "ebay")
        .in("external_id", externalIds),
    );
  }

  async insertObservations(searchId: string, listings: NormalizedListing[], tracked: Set<string>): Promise<void> {
    if (!listings.length) return;
    check(
      await this.db.from("price_observations").insert(
        listings.map((l) => ({
          search_id: searchId,
          platform: l.platform,
          external_id: l.externalId,
          price: l.price,
          kind: itemKind(l.title),
          tracked: tracked.has(l.externalId),
        })),
      ),
    );
  }

  async observedPrices(searchId: string, now: Date): Promise<Comp[]> {
    const since = new Date(now.getTime() - 14 * 864e5).toISOString();
    const rows = check(
      await this.db.from("price_observations").select("price, kind").eq("search_id", searchId).gte("observed_at", since)
        .order("observed_at", { ascending: false }).limit(1000),
    ) as Row[];
    return rows.map((r) => ({ price: Number(r.price), kind: r.kind ?? null }));
  }

  async sellSamples(searchId: string): Promise<SellSample[]> {
    const rows = check(
      await this.db.from("price_observations").select("kind, sold").eq("search_id", searchId).eq("tracked", true)
        .not("sold", "is", null).order("observed_at", { ascending: false }).limit(1000),
    ) as Row[];
    return rows.map((r) => ({ kind: r.kind ?? null, sold: r.sold === true }));
  }

  async allSellSamples(): Promise<SellSample[]> {
    const rows = check(
      await this.db.from("price_observations").select("kind, sold").eq("tracked", true).not("sold", "is", null)
        .order("observed_at", { ascending: false }).limit(5000),
    ) as Row[];
    return rows.map((r) => ({ kind: r.kind ?? null, sold: r.sold === true }));
  }

  async dueChecks(before: Date, limit: number): Promise<{ id: string; externalId: string }[]> {
    const rows = check(
      await this.db.from("price_observations").select("id, external_id").eq("tracked", true).is("checked_at", null)
        .lte("observed_at", before.toISOString()).order("observed_at", { ascending: true }).limit(limit),
    ) as Row[];
    return rows.map((r) => ({ id: String(r.id), externalId: r.external_id }));
  }

  async recordCheck(id: string, sold: boolean | null, now: Date): Promise<void> {
    check(
      await this.db.from("price_observations").update({ sold, checked_at: now.toISOString() }).eq("id", Number(id)),
    );
  }

  async upsertListings(searchId: string, listings: NormalizedListing[], now: Date): Promise<Map<string, string>> {
    if (!listings.length) return new Map();
    const rows = check(
      await this.db.from("listings").upsert(listings.map((l) => toRow(searchId, l, now)), {
        onConflict: "platform,external_id",
      })
        .select("id, external_id"),
    ) as Row[];
    return new Map(rows.map((r) => [r.external_id, r.id]));
  }

  async updateListingDetail(listingId: string, description: string | null, imageUrls: string[]): Promise<void> {
    check(await this.db.from("listings").update({ description, image_urls: imageUrls }).eq("id", listingId));
  }

  async insertDeal(listingId: string, d: DealResult): Promise<string | null> {
    const rows = check(
      await this.db.from("deals").upsert({
        listing_id: listingId,
        market_value: d.marketValue,
        margin_eur: d.marginEur,
        margin_pct: d.marginPct,
        score: d.score,
        comps_count: d.compsCount,
        confidence: d.confidence,
        warnings: d.warnings,
        sell_rate: d.sellRate,
      }, { onConflict: "listing_id", ignoreDuplicates: true }).select("id"),
    ) as Row[];
    return rows[0]?.id ?? null;
  }

  async pendingNotifications(minScore: number): Promise<{ dealId: string; deal: DealResult }[]> {
    const rows = check(
      await this.db.from("deals").select("*, listings(*)").eq("notified", false).eq("dismissed", false)
        .gte("score", minScore).order("score", { ascending: false }).limit(20),
    ) as Row[];
    return rows.map((r) => ({
      dealId: r.id,
      deal: {
        listing: fromRow(r.listings),
        marketValue: Number(r.market_value),
        marginEur: Number(r.margin_eur),
        marginPct: Number(r.margin_pct),
        score: r.score,
        compsCount: r.comps_count,
        confidence: Number(r.confidence),
        warnings: r.warnings,
        sellRate: r.sell_rate === null ? null : Number(r.sell_rate),
      },
    }));
  }

  async markNotified(dealId: string): Promise<void> {
    check(await this.db.from("deals").update({ notified: true }).eq("id", dealId));
  }
}

/** The cron job's secret lives in Vault; an optional SCAN_SECRET function secret overrides it. */
let scanSecret: string | null = Deno.env.get("SCAN_SECRET") ?? null;
async function expectedSecret(db: SupabaseClient): Promise<string | null> {
  if (scanSecret) return scanSecret;
  const { data, error } = await db.rpc("jarvis_scan_secret");
  if (error) throw new Error(`scan secret: ${error.message}`);
  scanSecret = typeof data === "string" && data.length >= 32 ? data : null;
  return scanSecret;
}

Deno.serve(async (req) => {
  const db = createClient(env("SUPABASE_URL"), env("SUPABASE_SERVICE_ROLE_KEY"), { auth: { persistSession: false } });
  const secret = await expectedSecret(db);
  if (!secret || req.headers.get("Authorization") !== `Bearer ${secret}`) {
    return new Response("unauthorized", { status: 401 });
  }
  const token = await getAppToken(env("EBAY_CLIENT_ID"), env("EBAY_CLIENT_SECRET"));
  const result = await runScan(new SupabaseStore(db), {
    search: (q, max) => searchItems(token, q, max),
    detail: (id) => getItemDescription(token, id),
    isGone: (id) => isItemGone(token, id),
    notify: (dealId, deal) =>
      sendDealMessage(
        env("TELEGRAM_BOT_TOKEN"),
        env("TELEGRAM_CHAT_ID"),
        deal,
        formatDealMessage(deal, env("APP_URL"), dealId),
      ),
  }, new Date());
  if (result.errors.length) console.error(result.errors);
  return Response.json(result);
});
