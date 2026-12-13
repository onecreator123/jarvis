import { assertEquals } from "@std/assert";
import { createHandler, type CheckDeps } from "./handler.ts";
import { hoodies, settings } from "../_shared/evaluate_test.ts";

const SEARCH = "3f8a2c1e-4b5d-4e6f-8a9b-0c1d2e3f4a5b";
const comps = hoodies([50, 52, 54, 55, 56, 56, 57, 58, 60, 62]);

function setup(o: { authorized?: boolean; prices?: ReturnType<typeof hoodies> } = {}) {
  const saved: { searchId: string; title: string; price: number }[] = [];
  const deps: CheckDeps = {
    authorized: () => Promise.resolve(o.authorized ?? true),
    loadSettings: () => Promise.resolve(settings),
    observedPrices: () => Promise.resolve(o.prices ?? comps),
    sellSamples: () => Promise.resolve([]),
    allSellSamples: () => Promise.resolve([]),
    save: (searchId, l) => {
      saved.push({ searchId, title: l.title, price: l.price });
      return Promise.resolve("deal-1");
    },
  };
  const h = createHandler(deps, () => new Date("2026-11-29T12:00:00Z"));
  const post = (body: unknown) =>
    h(new Request("http://x/check-deal", { method: "POST", body: JSON.stringify(body) }));
  return { post, saved };
}

const body = { url: "https://www.vinted.de/items/123-hoodie", title: "Polo Ralph Lauren Hoodie", price: "25", searchId: SEARCH };

Deno.test("check returns the rating without saving", async () => {
  const { post, saved } = setup();
  const res = await post(body);
  assertEquals(res.status, 200);
  const j = await res.json();
  assertEquals(j.result.marketValue, 56);
  assertEquals(j.result.worthIt, true);
  assertEquals(j.dealId, undefined);
  assertEquals(saved.length, 0);
});

Deno.test("save stores the deal and returns its id", async () => {
  const { post, saved } = setup();
  const j = await (await post({ ...body, price: "25,50", save: true })).json();
  assertEquals(j.dealId, "deal-1");
  assertEquals(saved, [{ searchId: SEARCH, title: "Polo Ralph Lauren Hoodie", price: 25.5 }]);
});

Deno.test("rejects logged-out requests", async () => {
  const { post } = setup({ authorized: false });
  assertEquals((await post(body)).status, 401);
});

Deno.test("rejects non-Vinted links, missing price and missing search", async () => {
  const { post } = setup();
  assertEquals((await post({ ...body, url: "https://ebay.de/itm/1" })).status, 400);
  assertEquals((await post({ ...body, price: "" })).status, 400);
  assertEquals((await post({ ...body, shipping: "abc" })).status, 400);
  assertEquals((await post({ ...body, searchId: "x" })).status, 400);
});

Deno.test("cannot save without comps", async () => {
  const { post, saved } = setup({ prices: [] });
  const res = await post({ ...body, save: true });
  assertEquals(res.status, 400);
  assertEquals(saved.length, 0);
});
