import AsyncStorage from "@react-native-async-storage/async-storage";
import { createClient } from "@supabase/supabase-js";
import { Platform as RNPlatform } from "react-native";
import { purchaseFromDeal } from "./purchase";
import type { AppSettings, CheckInput, CheckResult, DataSource, Deal, Platform, Purchase } from "./types";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Row = any;

function check<T>(r: { data: T; error: { message: string } | null }): T {
  if (r.error) throw new Error(r.error.message);
  return r.data;
}

const toDeal = (r: Row): Deal => ({
  id: r.id, marketValue: Number(r.market_value), marginEur: Number(r.margin_eur), marginPct: Number(r.margin_pct),
  score: r.score, compsCount: r.comps_count, warnings: r.warnings ?? [],
  sellRate: r.sell_rate === null || r.sell_rate === undefined ? null : Number(r.sell_rate), createdAt: r.created_at,
  listing: {
    id: r.listings.id, platform: r.listings.platform as Platform, title: r.listings.title, size: r.listings.size,
    condition: r.listings.condition, price: Number(r.listings.price),
    shipping: r.listings.shipping === null ? null : Number(r.listings.shipping), url: r.listings.url,
    imageUrls: r.listings.image_urls ?? [], description: r.listings.description, listedAt: r.listings.listed_at,
  },
});

const toPurchase = (r: Row): Purchase => ({
  id: r.id, listingId: r.listing_id, title: r.title, brand: r.brand, size: r.size, condition: r.condition,
  measurements: r.measurements, buyPrice: Number(r.buy_price),
  targetPrice: r.target_price === null ? null : Number(r.target_price), imageUrl: r.image_url, url: r.url,
  soldPrice: r.sold_price === null ? null : Number(r.sold_price), soldAt: r.sold_at, createdAt: r.created_at,
});

/** Reads the German error text the check-deal function sends back. */
async function functionError(error: Row): Promise<Error> {
  try {
    const body = await error?.context?.json?.();
    if (body?.error) return new Error(body.error);
  } catch {
    // fall through
  }
  return new Error("Jarvis ist gerade nicht erreichbar. Bitte nochmal versuchen.");
}

export function createSupabaseData(url: string, anonKey: string): DataSource {
  const db = createClient(url, anonKey, {
    auth: {
      storage: RNPlatform.OS === "web" ? undefined : AsyncStorage,
      persistSession: true,
      autoRefreshToken: true,
      detectSessionInUrl: false,
    },
  });

  return {
    demo: false,
    async signIn(email, password) {
      const { error } = await db.auth.signInWithPassword({ email, password });
      if (error) throw new Error("E-Mail oder Passwort falsch");
    },
    async signOut() {
      await db.auth.signOut();
    },
    async hasSession() {
      return !!(await db.auth.getSession()).data.session;
    },
    async listDeals(f) {
      let q = db.from("deals").select("*, listings!inner(*)").eq("dismissed", false).gte("margin_eur", f.minMargin);
      if (f.platform) q = q.eq("listings.platform", f.platform);
      return (check(await q.order("score", { ascending: false }).limit(50)) as Row[]).map(toDeal);
    },
    async getDeal(id) {
      const r = check(await db.from("deals").select("*, listings(*)").eq("id", id).maybeSingle());
      return r ? toDeal(r) : null;
    },
    async dismissDeal(id) {
      check(await db.from("deals").update({ dismissed: true }).eq("id", id));
    },
    async markPurchased(d) {
      const p = purchaseFromDeal(d);
      const r = check(
        await db.from("purchases").insert({
          listing_id: p.listingId, title: p.title, brand: p.brand, size: p.size, condition: p.condition,
          buy_price: p.buyPrice, target_price: p.targetPrice, image_url: p.imageUrl, url: p.url,
        }).select().single(),
      );
      return toPurchase(r);
    },
    async listPurchases() {
      return (check(await db.from("purchases").select("*").order("created_at", { ascending: false })) as Row[])
        .map(toPurchase);
    },
    async updatePurchase(id, patch) {
      const row: Row = {};
      if ("measurements" in patch) row.measurements = patch.measurements;
      if ("soldPrice" in patch) row.sold_price = patch.soldPrice;
      if ("soldAt" in patch) row.sold_at = patch.soldAt;
      check(await db.from("purchases").update(row).eq("id", id));
    },
    async listSearches() {
      return (check(await db.from("searches").select("*").order("created_at")) as Row[]).map((r) => ({
        id: r.id, query: r.query, maxPrice: r.max_price === null ? null : Number(r.max_price), active: r.active,
      }));
    },
    async addSearch(query, maxPrice) {
      check(await db.from("searches").insert({ query, max_price: maxPrice }));
    },
    async setSearchActive(id, active) {
      check(await db.from("searches").update({ active }).eq("id", id));
    },
    async deleteSearch(id) {
      check(await db.from("searches").delete().eq("id", id));
    },
    async getSettings(): Promise<AppSettings> {
      const rows = check(await db.from("settings").select("key, value")) as Row[];
      const v = Object.fromEntries(rows.map((r) => [r.key, r.value]));
      return {
        fees: v.fees, defaultShippingBuy: Number(v.default_shipping_buy), minMarginEur: Number(v.min_margin_eur),
        minScore: Number(v.min_score), notifyScore: Number(v.notify_score),
      };
    },
    async setThreshold(key, value) {
      check(await db.from("settings").upsert({ key, value }));
    },
    async checkDeal(input: CheckInput): Promise<CheckResult> {
      const { data, error } = await db.functions.invoke("check-deal", { body: { ...input, save: false } });
      if (error) throw await functionError(error);
      return data.result;
    },
    async saveCheckedDeal(input: CheckInput): Promise<string> {
      const { data, error } = await db.functions.invoke("check-deal", { body: { ...input, save: true } });
      if (error) throw await functionError(error);
      return data.dealId;
    },
  };
}
