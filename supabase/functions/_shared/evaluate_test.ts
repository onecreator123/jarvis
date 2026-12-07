import { assertEquals } from "@std/assert";
import { evaluateListings } from "./evaluate.ts";
import type { Comp, NormalizedListing, Settings } from "./types.ts";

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
export const hoodies = (prices: number[]): Comp[] => prices.map((price) => ({ price, kind: "hoodie" }));
const obs = hoodies([52, 55, 56, 56, 57, 58, 60, 54, 55, 56, 57, 59]);

Deno.test("polo listing becomes a deal", () => {
  const r = evaluateListings({
    listings: [listing()],
    comps: obs,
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
    comps: obs,
    knownExternalIds: new Set(["1"]),
    settings,
    now,
  });
  assertEquals(r, []);
});

Deno.test("listing above market value is no deal", () => {
  const r = evaluateListings({
    listings: [listing({ price: 70 })],
    comps: obs,
    knownExternalIds: new Set(),
    settings,
    now,
  });
  assertEquals(r, []);
});

Deno.test("missing shipping uses default shipping", () => {
  const r = evaluateListings({
    listings: [listing({ shipping: null })],
    comps: obs,
    knownExternalIds: new Set(),
    settings,
    now,
  });
  assertEquals(r[0].marginEur, 21.02);
});

Deno.test("deals sorted by score descending", () => {
  const r = evaluateListings({
    listings: [listing(), listing({ externalId: "2", price: 18 })],
    comps: obs,
    knownExternalIds: new Set(),
    settings,
    now,
  });
  assertEquals(r.map((d) => d.listing.externalId), ["2", "1"]);
});

Deno.test("no observations means no deal", () => {
  const r = evaluateListings({ listings: [listing()], comps: [], knownExternalIds: new Set(), settings, now });
  assertEquals(r, []);
});

Deno.test("fewer than 5 comps of the same kind raise no deal", () => {
  const r = evaluateListings({
    listings: [listing({ price: 20 })],
    comps: hoodies([60, 62, 64, 66]),
    knownExternalIds: new Set(),
    settings,
    now,
  });
  assertEquals(r, []);
});

Deno.test("a T-shirt is priced against T-shirts, not against jackets of the same search", () => {
  const comps: Comp[] = [
    ...[25, 26, 27, 28, 30].map((price) => ({ price, kind: "tshirt" })),
    ...[150, 160, 170, 180, 190, 200].map((price) => ({ price, kind: "jacke" })),
  ];
  const r = evaluateListings({
    listings: [listing({ title: "Stone Island T-Shirt M", price: 20 })],
    comps,
    knownExternalIds: new Set(),
    settings,
    now,
  });
  assertEquals(r, []);
});

Deno.test("titles that are not clothing raise no deal", () => {
  const r = evaluateListings({
    listings: [listing({ title: "One Vote Away: How a Single Supreme Court Seat", price: 5 })],
    comps: hoodies([80, 85, 90, 85, 85]).map((c) => ({ ...c, kind: null })),
    knownExternalIds: new Set(),
    settings,
    now,
  });
  assertEquals(r, []);
});

Deno.test("measured sell speed raises the score of fast kinds and is kept on the deal", () => {
  const args = { listings: [listing()], comps: obs, knownExternalIds: new Set<string>(), settings, now };
  const neutral = evaluateListings(args)[0];
  const fast = evaluateListings({ ...args, sellRates: new Map([["hoodie", 0.6]]) })[0];
  const slow = evaluateListings({ ...args, sellRates: new Map([["hoodie", 0.05]]) })[0];
  assertEquals(neutral.sellRate, null);
  assertEquals(fast.sellRate, 0.6);
  assertEquals(fast.score > neutral.score && neutral.score > slow.score, true);
});
