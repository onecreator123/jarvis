import { purchaseFromDeal } from "./purchase";
import type { AppSettings, CheckInput, CheckResult, DataSource, Deal, Purchase, Search } from "./types";

const ago = (min: number) => new Date(Date.now() - min * 60000).toISOString();
const img = (seed: string) => `https://picsum.photos/seed/${seed}/600/600`;

function deal(
  id: string, title: string, platform: Deal["listing"]["platform"], price: number, market: number, margin: number,
  score: number, comps: number, warnings: string[], minutes: number, size: string,
): Deal {
  return {
    id, marketValue: market, marginEur: margin, marginPct: Math.round((margin / (price + 4.99)) * 100) / 100, score,
    compsCount: comps, warnings, sellRate: comps >= 9 ? Math.round(comps * 4) / 100 : null, createdAt: ago(minutes),
    listing: {
      id: `l-${id}`, platform, title, size, condition: "Gebraucht", price, shipping: 4.99,
      url: "https://www.ebay.de", imageUrls: [img(id), img(id + "b")],
      description: "Getragen, aber in sehr gutem Zustand. Keine Flecken, keine Löcher. Nichtraucherhaushalt.",
      listedAt: ago(minutes),
    },
  };
}

/** Sample data so the app can be tried before Supabase is set up. Changes live only until reload. */
export function createDemoData(): DataSource {
  let deals: Deal[] = [
    deal("1", "Polo Ralph Lauren Hoodie Navy", "ebay", 25, 56, 21.02, 67, 12, [], 8, "L"),
    deal("2", "Carhartt WIP Detroit Jacket", "ebay", 45, 110, 55.02, 84, 15, [], 22, "M"),
    deal("3", "Stone Island Sweatshirt", "vinted", 30, 95, 52.36, 61, 4, ["Marktwert unsicher"], 50, "XL"),
    deal("4", "The North Face Nuptse 700", "ebay", 60, 135, 65.02, 79, 9, [], 130, "S"),
    deal("5", "Nike Vintage Windbreaker 90s", "kleinanzeigen", 18, 42, 14.04, 52, 7, ["Neuer Verkäufer"], 400, "L"),
  ];
  let purchases: Purchase[] = [];
  let searches: Search[] = [
    { id: "s1", query: "Polo Ralph Lauren Hoodie", maxPrice: 40, active: true },
    { id: "s2", query: "Carhartt Jacke", maxPrice: 70, active: true },
  ];
  const settings: AppSettings = {
    fees: {
      ebay: { buyerFee: 0, buyerFeePct: 0, sellFeePct: 0, shippingSell: 4.99 },
      vinted: { buyerFee: 0.7, buyerFeePct: 0.05, sellFeePct: 0, shippingSell: 4.99 },
      kleinanzeigen: { buyerFee: 0, buyerFeePct: 0, sellFeePct: 0, shippingSell: 4.99 },
    },
    defaultShippingBuy: 4.99,
    minMarginEur: 10,
    minScore: 50,
    notifyScore: 75,
  };
  const id = () => Math.random().toString(36).slice(2);
  const num = (t: string) => Number(t.replace(",", "."));

  /** Demo: every search pretends its items usually sell for 56 €. */
  function demoCheck(input: CheckInput): CheckResult {
    const price = num(input.price);
    if (!/vinted\./i.test(input.url) || !input.title.trim() || !(price > 0) || !input.searchId) {
      throw new Error("Bitte Link, Titel, Preis und Vergleichssuche ausfüllen.");
    }
    const f = settings.fees.vinted;
    const ship = input.shipping.trim() ? num(input.shipping) : settings.defaultShippingBuy;
    const cost = price + f.buyerFee + price * f.buyerFeePct + ship;
    const marginEur = Math.round((56 - f.shippingSell - cost) * 100) / 100;
    const marginPct = Math.round((marginEur / cost) * 100) / 100;
    const score = Math.max(0, Math.min(100, Math.round(20 + marginEur * 2)));
    return {
      marketValue: 56, compsCount: 12, marginEur, marginPct, score, warnings: [], sellRate: 0.48,
      worthIt: marginEur >= settings.minMarginEur && score >= settings.minScore,
    };
  }

  return {
    demo: true,
    signIn: async () => {},
    signOut: async () => {},
    hasSession: async () => true,
    listDeals: async (f) =>
      deals.filter((d) => d.marginEur >= f.minMargin && (!f.platform || d.listing.platform === f.platform))
        .sort((a, b) => b.score - a.score),
    getDeal: async (dealId) => deals.find((d) => d.id === dealId) ?? null,
    dismissDeal: async (dealId) => {
      deals = deals.filter((d) => d.id !== dealId);
    },
    markPurchased: async (d) => {
      const p: Purchase = { ...purchaseFromDeal(d), id: id(), createdAt: new Date().toISOString() };
      purchases = [p, ...purchases];
      return p;
    },
    listPurchases: async () => purchases,
    updatePurchase: async (pid, patch) => {
      purchases = purchases.map((p) => (p.id === pid ? { ...p, ...patch } : p));
    },
    listSearches: async () => searches,
    addSearch: async (query, maxPrice) => {
      searches = [...searches, { id: id(), query, maxPrice, active: true }];
    },
    setSearchActive: async (sid, active) => {
      searches = searches.map((s) => (s.id === sid ? { ...s, active } : s));
    },
    deleteSearch: async (sid) => {
      searches = searches.filter((s) => s.id !== sid);
    },
    getSettings: async () => settings,
    setThreshold: async (key, value) => {
      if (key === "min_margin_eur") settings.minMarginEur = value;
      if (key === "min_score") settings.minScore = value;
      if (key === "notify_score") settings.notifyScore = value;
    },
    checkDeal: async (input) => demoCheck(input),
    saveCheckedDeal: async (input) => {
      const r = demoCheck(input);
      const d = deal(id(), input.title, "vinted", num(input.price), 56, r.marginEur!, r.score!, 12, [], 0, input.size);
      d.listing.url = input.url;
      deals = [d, ...deals];
      return d.id;
    },
  };
}
