import { assertEquals, assertRejects } from "@std/assert";
import { getAppToken, getItemDescription, isItemGone, mapItemSummary, searchItems } from "./ebay.ts";

const fixture = JSON.parse(await Deno.readTextFile(new URL("./fixtures/ebay_search.json", import.meta.url)));

type Call = { url: string; init?: RequestInit };
function fakeFetch(body: unknown, status = 200) {
  const calls: Call[] = [];
  const fn = (input: string | URL | Request, init?: RequestInit) => {
    calls.push({ url: String(input), init });
    return Promise.resolve(new Response(JSON.stringify(body), { status }));
  };
  return { fn: fn as typeof fetch, calls };
}

Deno.test("mapItemSummary maps full item", () => {
  assertEquals(mapItemSummary(fixture.itemSummaries[0]), {
    platform: "ebay",
    externalId: "v1|116000000001|0",
    title: "Polo Ralph Lauren Hoodie Navy Gr. L",
    brand: null,
    size: "L",
    condition: "Gebraucht",
    price: 25,
    shipping: 5.49,
    currency: "EUR",
    url: "https://www.ebay.de/itm/116000000001",
    imageUrls: ["https://i.ebayimg.com/images/g/aaa/s-l1600.jpg", "https://i.ebayimg.com/images/g/bbb/s-l1600.jpg"],
    listedAt: "2026-11-29T12:00:00.000Z",
    sellerFeedbackCount: 42,
  });
});

Deno.test("mapItemSummary without shippingOptions gives shipping null", () => {
  const l = mapItemSummary(fixture.itemSummaries[1]);
  assertEquals(l?.shipping, null);
  assertEquals(l?.size, "XL");
});

Deno.test("mapItemSummary free shipping is 0, not null", () => {
  assertEquals(mapItemSummary(fixture.itemSummaries[2])?.shipping, 0);
});

Deno.test("mapItemSummary rejects price 0 and non-EUR", () => {
  const base = fixture.itemSummaries[0];
  assertEquals(mapItemSummary({ ...base, price: { value: "0.00", currency: "EUR" } }), null);
  assertEquals(mapItemSummary({ ...base, price: { value: "25.00", currency: "USD" } }), null);
  assertEquals(mapItemSummary({ foo: 1 }), null);
});

Deno.test("getAppToken posts client credentials", async () => {
  const f = fakeFetch({ access_token: "tok123", expires_in: 7200 });
  assertEquals(await getAppToken("id", "secret", f.fn), "tok123");
  assertEquals(f.calls[0].url, "https://api.ebay.com/identity/v1/oauth2/token");
  const h = new Headers(f.calls[0].init?.headers);
  assertEquals(h.get("Authorization"), "Basic " + btoa("id:secret"));
  assertEquals(
    String(f.calls[0].init?.body),
    "grant_type=client_credentials&scope=https%3A%2F%2Fapi.ebay.com%2Foauth%2Fapi_scope",
  );
});

Deno.test("searchItems builds url and maps results", async () => {
  const f = fakeFetch(fixture);
  const items = await searchItems("tok", "polo ralph lauren hoodie", 40, f.fn);
  assertEquals(items.length, 3);
  const u = new URL(f.calls[0].url);
  assertEquals(u.origin + u.pathname, "https://api.ebay.com/buy/browse/v1/item_summary/search");
  assertEquals(u.searchParams.get("q"), "polo ralph lauren hoodie");
  assertEquals(u.searchParams.get("sort"), "newlyListed");
  assertEquals(u.searchParams.get("limit"), "200");
  assertEquals(u.searchParams.get("filter"), "buyingOptions:{FIXED_PRICE},conditions:{USED},price:[..40],priceCurrency:EUR");
  assertEquals(u.searchParams.get("category_ids"), "11450");
  const h = new Headers(f.calls[0].init?.headers);
  assertEquals(h.get("X-EBAY-C-MARKETPLACE-ID"), "EBAY_DE");
  assertEquals(h.get("Authorization"), "Bearer tok");
});

Deno.test("searchItems without maxPrice has no price filter", async () => {
  const f = fakeFetch({ total: 0 });
  assertEquals(await searchItems("tok", "x", null, f.fn), []);
  assertEquals(new URL(f.calls[0].url).searchParams.get("filter"), "buyingOptions:{FIXED_PRICE},conditions:{USED}");
});

Deno.test("searchItems throws on 429", async () => {
  const f = fakeFetch({ errors: [] }, 429);
  await assertRejects(() => searchItems("tok", "x", null, f.fn), Error, "ebay 429");
});

Deno.test("getItemDescription returns description and all images", async () => {
  const f = fakeFetch({
    description: "<p>Top Zustand</p>",
    image: { imageUrl: "https://i/1.jpg" },
    additionalImages: [{ imageUrl: "https://i/2.jpg" }],
  });
  assertEquals(await getItemDescription("tok", "v1|116000000001|0", f.fn), {
    description: "<p>Top Zustand</p>",
    imageUrls: ["https://i/1.jpg", "https://i/2.jpg"],
  });
  assertEquals(f.calls[0].url, "https://api.ebay.com/buy/browse/v1/item/v1%7C116000000001%7C0");
});

Deno.test("every eBay request has a timeout signal", async () => {
  const f = fakeFetch(fixture);
  await searchItems("tok", "x", null, f.fn);
  const t = fakeFetch({ access_token: "a" });
  await getAppToken("id", "s", t.fn);
  const d = fakeFetch({});
  await getItemDescription("tok", "1", d.fn);
  for (const c of [f.calls[0], t.calls[0], d.calls[0]]) assertEquals(c.init?.signal instanceof AbortSignal, true);
});

Deno.test("isItemGone: 404 means gone", async () => {
  const f = fakeFetch({ errors: [{ errorId: 11001 }] }, 404);
  assertEquals(await isItemGone("tok", "v1|1|0", new Date(), f.fn), true);
  assertEquals(f.calls[0].url, "https://api.ebay.com/buy/browse/v1/item/v1%7C1%7C0?fieldgroups=COMPACT");
  assertEquals(f.calls[0].init?.signal instanceof AbortSignal, true);
});

Deno.test("isItemGone: online, sold out or ended", async () => {
  const now = new Date("2026-12-10T12:00:00Z");
  const online = { estimatedAvailabilities: [{ estimatedAvailabilityStatus: "IN_STOCK" }], itemEndDate: "2027-01-01T00:00:00Z" };
  assertEquals(await isItemGone("t", "1", now, fakeFetch(online).fn), false);
  const soldOut = { estimatedAvailabilities: [{ estimatedAvailabilityStatus: "OUT_OF_STOCK" }] };
  assertEquals(await isItemGone("t", "1", now, fakeFetch(soldOut).fn), true);
  assertEquals(await isItemGone("t", "1", now, fakeFetch({ itemEndDate: "2026-12-09T00:00:00Z" }).fn), true);
});

Deno.test("isItemGone: other errors are thrown", async () => {
  await assertRejects(() => isItemGone("t", "1", new Date(), fakeFetch({}, 500).fn), Error, "ebay 500");
});
