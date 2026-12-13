// "Vinted-Deal prüfen": Toni pastes a Vinted link and price; Jarvis rates it against eBay comps.
// Runs with the logged-in user's token, so row level security applies as in the app.
import { createClient } from "@supabase/supabase-js";
import type { Settings } from "../_shared/types.ts";
import { createHandler } from "./handler.ts";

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

Deno.serve(async (req) => {
  const auth = req.headers.get("Authorization") ?? "";
  const db = createClient(env("SUPABASE_URL"), env("SUPABASE_ANON_KEY"), {
    auth: { persistSession: false },
    global: { headers: { Authorization: auth } },
  });
  const handler = createHandler({
    async authorized() {
      const token = auth.replace(/^Bearer\s+/i, "");
      if (!token) return false;
      const { data, error } = await db.auth.getUser(token);
      return !error && !!data.user;
    },
    async loadSettings(): Promise<Settings> {
      const rows = check(await db.from("settings").select("key, value")) as Row[];
      const v = Object.fromEntries(rows.map((r) => [r.key, r.value]));
      return {
        fees: v.fees,
        defaultShippingBuy: Number(v.default_shipping_buy),
        minMarginEur: Number(v.min_margin_eur),
        minScore: Number(v.min_score),
        notifyScore: Number(v.notify_score),
      };
    },
    async observedPrices(searchId, now) {
      const since = new Date(now.getTime() - 14 * 864e5).toISOString();
      const rows = check(
        await db.from("price_observations").select("price, kind").eq("search_id", searchId).gte("observed_at", since)
          .order("observed_at", { ascending: false }).limit(1000),
      ) as Row[];
      return rows.map((r) => ({ price: Number(r.price), kind: r.kind ?? null }));
    },
    async sellSamples(searchId) {
      const rows = check(
        await db.from("price_observations").select("kind, sold").eq("search_id", searchId).eq("tracked", true)
          .not("sold", "is", null).order("observed_at", { ascending: false }).limit(1000),
      ) as Row[];
      return rows.map((r) => ({ kind: r.kind ?? null, sold: r.sold === true }));
    },
    async allSellSamples() {
      const rows = check(
        await db.from("price_observations").select("kind, sold").eq("tracked", true).not("sold", "is", null)
          .order("observed_at", { ascending: false }).limit(5000),
      ) as Row[];
      return rows.map((r) => ({ kind: r.kind ?? null, sold: r.sold === true }));
    },
    async save(searchId, l, c, now) {
      const listing = check(
        await db.from("listings").upsert({
          platform: l.platform, external_id: l.externalId, search_id: searchId, title: l.title, size: l.size,
          price: l.price, shipping: l.shipping, currency: l.currency, url: l.url, seen_at: now.toISOString(),
        }, { onConflict: "platform,external_id" }).select("id").single(),
      ) as Row;
      // notified: true, because Toni found this deal himself and needs no Telegram message for it.
      const deal = check(
        await db.from("deals").upsert({
          listing_id: listing.id, market_value: c.marketValue, margin_eur: c.marginEur, margin_pct: c.marginPct,
          score: c.score, comps_count: c.compsCount, confidence: c.confidence, warnings: c.warnings,
          sell_rate: c.sellRate, notified: true, dismissed: false,
        }, { onConflict: "listing_id" }).select("id").single(),
      ) as Row;
      return deal.id;
    },
  });
  try {
    return await handler(req);
  } catch (e) {
    console.error(e);
    return Response.json({ error: "Da ist etwas schiefgelaufen. Bitte nochmal versuchen." }, {
      status: 500,
      headers: { "Access-Control-Allow-Origin": "*" },
    });
  }
});
