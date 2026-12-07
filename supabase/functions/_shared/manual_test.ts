import { assertEquals } from "@std/assert";
import { checkListing, parseVintedUrl } from "./manual.ts";
import { hoodies, listing, settings } from "./evaluate_test.ts";

Deno.test("parseVintedUrl: item link with slug and tracking", () => {
  assertEquals(
    parseVintedUrl("https://www.vinted.de/items/5123456789-polo-ralph-lauren-hoodie?referrer=catalog"),
    { externalId: "5123456789", url: "https://www.vinted.de/items/5123456789" },
  );
});

Deno.test("parseVintedUrl: other Vinted countries and no www", () => {
  assertEquals(parseVintedUrl("vinted.fr/items/42")?.url, "https://www.vinted.fr/items/42");
});

Deno.test("parseVintedUrl: link inside shared text", () => {
  assertEquals(
    parseVintedUrl("Schau mal: https://www.vinted.de/items/777-jacke danke")?.externalId,
    "777",
  );
});

Deno.test("parseVintedUrl: rejects non-Vinted and look-alike hosts", () => {
  assertEquals(parseVintedUrl("https://www.ebay.de/itm/123"), null);
  assertEquals(parseVintedUrl("https://vinted.de.evil.com/items/1"), null);
  assertEquals(parseVintedUrl("https://www.vinted.de/member/1"), null);
});

const now = new Date("2026-11-29T12:10:00Z");
const vinted = listing({ platform: "vinted", externalId: "5", price: 25, shipping: null, listedAt: null, sellerFeedbackCount: null });
const comps = hoodies([50, 52, 54, 55, 56, 56, 57, 58, 60, 62]);

Deno.test("checkListing: worth it with enough comps", () => {
  const r = checkListing({ listing: vinted, comps, settings, now });
  assertEquals(r.marketValue, 56);
  assertEquals(r.compsCount, 10);
  // cost 25 + 0.70 + 1.25 + 4.99 = 31.94; revenue 56 − 4.99 = 51.01
  assertEquals(r.marginEur, 19.07);
  assertEquals(r.warnings, []);
  assertEquals(r.worthIt, true);
});

Deno.test("checkListing: returns numbers even when not worth it", () => {
  const r = checkListing({ listing: { ...vinted, price: 45 }, comps, settings, now });
  assertEquals(r.worthIt, false);
  assertEquals(typeof r.score, "number");
  assertEquals(r.marginEur! < settings.minMarginEur, true);
});

Deno.test("checkListing: no comps gives no market value", () => {
  const r = checkListing({ listing: vinted, comps: [], settings, now });
  assertEquals(r.marketValue, null);
  assertEquals(r.marginEur, null);
  assertEquals(r.score, null);
  assertEquals(r.worthIt, false);
});

Deno.test("checkListing: uses same-kind comps when there are enough", () => {
  const mixed = [...comps, ...[150, 160, 170].map((price) => ({ price, kind: "jacke" }))];
  assertEquals(checkListing({ listing: vinted, comps: mixed, settings, now }).marketValue, 56);
});

Deno.test("checkListing: falls back to all comps and says so when the kind is unknown", () => {
  const r = checkListing({ listing: { ...vinted, title: "Polo Ralph Lauren Teil" }, comps, settings, now });
  assertEquals(r.marketValue, 56);
  assertEquals(r.warnings.includes("Marktwert unsicher"), true);
});

Deno.test("checkListing: uses the measured sell speed of the kind", () => {
  const r = checkListing({ listing: vinted, comps, sellRates: new Map([["hoodie", 0.7]]), settings, now });
  assertEquals(r.sellRate, 0.7);
  assertEquals(r.score! > checkListing({ listing: vinted, comps, settings, now }).score!, true);
});
