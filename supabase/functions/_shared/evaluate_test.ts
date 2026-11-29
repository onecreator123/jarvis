import { assertEquals } from "@std/assert";
import { evaluateListings } from "./evaluate.ts";
import type { NormalizedListing, Settings } from "./types.ts";

export const settings: Settings = {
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
const now = new Date("2026-11-29T12:10:00Z");
export const listing = (o: Partial<NormalizedListing> = {}): NormalizedListing => ({
  platform: "ebay",
  externalId: "1",
  title: "Polo Ralph Lauren Hoodie L",
  brand: null,
  size: "L",
  condition: "Gebraucht",
  price: 25,
  shipping: 4.99,
  currency: "EUR",
  url: "https://ebay.de/itm/1",
  imageUrls: [],
  listedAt: "2026-11-29T12:00:00Z",
  sellerFeedbackCount: 42,
  ...o,
});
const obs = [52, 55, 56, 56, 57, 58, 60, 54, 55, 56, 57, 59];

Deno.test("polo listing becomes a deal", () => {
  const r = evaluateListings({
    listings: [listing()],
    observedPrices: obs,
    knownExternalIds: new Set(),
    settings,
    now,
  });
  assertEquals(r.length, 1);
  assertEquals(r[0].marketValue, 56);
  assertEquals(r[0].compsCount, 12);
  assertEquals(r[0].marginEur, 21.02);
  assertEquals(r[0].score, 67);
  assertEquals(r[0].warnings, []);
});

Deno.test("known listing is skipped", () => {
  const r = evaluateListings({
    listings: [listing()],
    observedPrices: obs,
    knownExternalIds: new Set(["1"]),
    settings,
    now,
  });
  assertEquals(r, []);
});

Deno.test("listing above market value is no deal", () => {
  const r = evaluateListings({
    listings: [listing({ price: 70 })],
    observedPrices: obs,
    knownExternalIds: new Set(),
    settings,
    now,
  });
  assertEquals(r, []);
});

Deno.test("missing shipping uses default shipping", () => {
  const r = evaluateListings({
    listings: [listing({ shipping: null })],
    observedPrices: obs,
    knownExternalIds: new Set(),
    settings,
    now,
  });
  assertEquals(r[0].marginEur, 21.02);
});

Deno.test("deals sorted by score descending", () => {
  const r = evaluateListings({
    listings: [listing(), listing({ externalId: "2", price: 15 })],
    observedPrices: obs,
    knownExternalIds: new Set(),
    settings,
    now,
  });
  assertEquals(r.map((d) => d.listing.externalId), ["2", "1"]);
});

Deno.test("no observations means no deal", () => {
  const r = evaluateListings({ listings: [listing()], observedPrices: [], knownExternalIds: new Set(), settings, now });
  assertEquals(r, []);
});

Deno.test("few comps still shown with uncertainty warning when score allows", () => {
  const r = evaluateListings({
    listings: [listing({ price: 20 })],
    observedPrices: [60, 62, 64],
    knownExternalIds: new Set(),
    settings,
    now,
  });
  assertEquals(r.length, 1);
  assertEquals(r[0].warnings, ["Marktwert unsicher"]);
  assertEquals(r[0].confidence, 0.2);
});
