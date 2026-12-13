import { assertEquals } from "@std/assert";
import { MAX_CHECKS_PER_RUN, MAX_DETAILS_PER_RUN, MAX_NOTIFY_PER_RUN, runScan, type ScanSources, type ScanStore, type SearchRow } from "./scan.ts";
import type { DealResult, NormalizedListing } from "./types.ts";
import { listing, settings } from "./evaluate_test.ts";
import { itemKind } from "./kind.ts";

const now = new Date("2026-11-29T12:10:00Z");

class MemStore implements ScanStore {
  searches: SearchRow[] = [];
  obs: {
    id: string;
    searchId: string;
    externalId: string;
    price: number;
    kind: string | null;
    tracked: boolean;
    observedAt: Date;
    sold?: boolean | null;
    checkedAt?: Date;
  }[] = [];
  runAt = now;
  listings = new Map<
    string,
    { id: string; searchId: string; listing: NormalizedListing; description?: string | null }
  >();
  deals = new Map<string, { listingId: string; deal: DealResult; notified: boolean }>();
  activeSearches() {
    return Promise.resolve(this.searches);
  }
  loadSettings() {
    return Promise.resolve(settings);
  }
  knownExternalIds(externalIds: string[]) {
    return Promise.resolve(new Set(externalIds.filter((id) => this.listings.has(id))));
  }
  touchListings() {
    return Promise.resolve();
  }
  insertObservations(searchId: string, ls: NormalizedListing[], tracked: Set<string>) {
    for (const l of ls) {
      this.obs.push({
        id: `O${this.obs.length}`, searchId, externalId: l.externalId, price: l.price, kind: itemKind(l.title),
        tracked: tracked.has(l.externalId), observedAt: this.runAt,
      });
    }
    return Promise.resolve();
  }
  sellSamples(searchId: string) {
    return Promise.resolve(
      this.obs.filter((o) => o.searchId === searchId && o.tracked && typeof o.sold === "boolean")
        .map((o) => ({ kind: o.kind, sold: o.sold as boolean })),
    );
  }
  allSellSamples() {
    return Promise.resolve(
      this.obs.filter((o) => o.tracked && typeof o.sold === "boolean").map((o) => ({ kind: o.kind, sold: o.sold as boolean })),
    );
  }
  dueChecks(before: Date, limit: number) {
    return Promise.resolve(
      this.obs.filter((o) => o.tracked && !o.checkedAt && o.observedAt <= before).slice(0, limit)
        .map((o) => ({ id: o.id, externalId: o.externalId })),
    );
  }
  recordCheck(id: string, sold: boolean | null, at: Date) {
    const o = this.obs.find((x) => x.id === id)!;
    o.sold = sold;
    o.checkedAt = at;
    return Promise.resolve();
  }
  observedPrices(searchId: string) {
    return Promise.resolve(this.obs.filter((o) => o.searchId === searchId).map(({ price, kind }) => ({ price, kind })));
  }
  upsertListings(searchId: string, ls: NormalizedListing[]) {
    const ids = new Map<string, string>();
    for (const l of ls) {
      const prev = this.listings.get(l.externalId);
      const id = prev?.id ?? `L${l.externalId}`;
      this.listings.set(l.externalId, { id, searchId, listing: l, description: prev?.description });
      ids.set(l.externalId, id);
    }
    return Promise.resolve(ids);
  }
  updateListingDetail(listingId: string, description: string | null) {
    for (const v of this.listings.values()) if (v.id === listingId) v.description = description;
    return Promise.resolve();
  }
  insertDeal(listingId: string, deal: DealResult) {
    if ([...this.deals.values()].some((d) => d.listingId === listingId)) return Promise.resolve(null);
    const id = `D${listingId}`;
    this.deals.set(id, { listingId, deal, notified: false });
    return Promise.resolve(id);
  }
  pendingNotifications(minScore: number) {
    return Promise.resolve(
      [...this.deals.entries()].filter(([, d]) => !d.notified && d.deal.score >= minScore).map(([dealId, d]) => ({
        dealId,
        deal: d.deal,
      })),
    );
  }
  markNotified(dealId: string) {
    this.deals.get(dealId)!.notified = true;
    return Promise.resolve();
  }
}

// 12 market comps around 56 € plus one great deal at 10 € (score ≥ 75)
const market = [52, 55, 56, 56, 57, 58, 60, 54, 55, 56, 57, 59].map((p, i) =>
  listing({ externalId: `m${i}`, price: p, listedAt: "2026-11-28T12:00:00Z" })
);
const hot = listing({ externalId: "hot", price: 22, shipping: 0 });

function sources(over: Partial<ScanSources> = {}) {
  const sent: string[] = [];
  const s: ScanSources = {
    search: () => Promise.resolve([...market, hot]),
    detail: () => Promise.resolve({ description: "Top", imageUrls: ["https://img/1.jpg"] }),
    isGone: () => Promise.resolve(true),
    notify: (dealId) => {
      sent.push(dealId);
      return Promise.resolve();
    },
    ...over,
  };
  return { s, sent };
}

Deno.test("first scan records all listings and observations", async () => {
  const store = new MemStore();
  store.searches = [{ id: "s1", query: "polo", maxPrice: 60 }];
  const { s } = sources();
  const r = await runScan(store, s, now);
  assertEquals(r.searches, 1);
  assertEquals(r.listings, 13);
  assertEquals(store.obs.length, 13);
});

Deno.test("hot deal is stored, detailed and notified once across runs", async () => {
  const store = new MemStore();
  store.searches = [{ id: "s1", query: "polo", maxPrice: 60 }];
  let call = 0;
  const { s, sent } = sources({
    search: () => Promise.resolve(call++ === 0 ? market : [...market, hot]),
  });
  await runScan(store, s, now);
  const r2 = await runScan(store, s, now);
  const r3 = await runScan(store, s, now);
  assertEquals(r2.deals, 1);
  assertEquals(r3.deals, 0);
  assertEquals(sent, ["DLhot"]);
  assertEquals(store.listings.get("hot")?.description, "Top");
  assertEquals(store.obs.length, 13);
});

Deno.test("failing search does not stop the next one", async () => {
  const store = new MemStore();
  store.searches = [{ id: "bad", query: "bad", maxPrice: null }, { id: "s1", query: "polo", maxPrice: 60 }];
  const { s } = sources({
    search: (q) => q === "bad" ? Promise.reject(new Error("ebay 429")) : Promise.resolve(market),
  });
  const r = await runScan(store, s, now);
  assertEquals(r.errors, ["bad: ebay 429"]);
  assertEquals(r.listings, 12);
});

Deno.test("failed notification is retried on the next run", async () => {
  const store = new MemStore();
  store.searches = [{ id: "s1", query: "polo", maxPrice: 60 }];
  let call = 0;
  let fail = true;
  const sent: string[] = [];
  const s: ScanSources = {
    search: () => Promise.resolve(call++ === 0 ? market : [...market, hot]),
    detail: () => Promise.resolve({ description: null, imageUrls: [] }),
    isGone: () => Promise.resolve(false),
    notify: (id) => {
      if (fail) return Promise.reject(new Error("telegram 429"));
      sent.push(id);
      return Promise.resolve();
    },
  };
  await runScan(store, s, now);
  const r2 = await runScan(store, s, now);
  assertEquals(r2.notified, 0);
  assertEquals(r2.errors, ["notify DLhot: telegram 429"]);
  fail = false;
  const r3 = await runScan(store, s, now);
  assertEquals(r3.notified, 1);
  assertEquals(sent, ["DLhot"]);
});

Deno.test("failing detail fetch still stores the deal", async () => {
  const store = new MemStore();
  store.searches = [{ id: "s1", query: "polo", maxPrice: 60 }];
  let call = 0;
  const { s } = sources({
    search: () => Promise.resolve(call++ === 0 ? market : [...market, hot]),
    detail: () => Promise.reject(new Error("ebay 500")),
  });
  await runScan(store, s, now);
  const r = await runScan(store, s, now);
  assertEquals(r.deals, 1);
});

Deno.test("item found by two searches is observed and evaluated once", async () => {
  const store = new MemStore();
  store.searches = [{ id: "s1", query: "polo", maxPrice: null }, { id: "s2", query: "ralph", maxPrice: null }];
  let call = 0;
  const { s, sent } = sources({
    search: () => Promise.resolve(call++ < 2 ? market : [...market, hot]),
  });
  await runScan(store, s, now);
  const r2 = await runScan(store, s, now);
  const r3 = await runScan(store, s, now);
  assertEquals(store.obs.length, 13);
  assertEquals(r2.deals + r3.deals, 1);
  assertEquals(sent, ["DLhot"]);
});

Deno.test("max price filters deals but not the market comps", async () => {
  const store = new MemStore();
  store.searches = [{ id: "s1", query: "polo", maxPrice: 20 }];
  const asked: (number | null)[] = [];
  let call = 0;
  const { s } = sources({
    search: (_q, max) => {
      asked.push(max);
      return Promise.resolve(
        call++ === 0 ? market : [...market, hot, listing({ externalId: "cheap", price: 15, shipping: 0 })],
      );
    },
  });
  await runScan(store, s, now);
  const r = await runScan(store, s, now);
  assertEquals(asked, [null, null]);
  assertEquals(r.deals, 1);
  assertEquals([...store.deals.keys()], ["DLcheap"]);
});

Deno.test("details only for new deals and at most MAX_DETAILS_PER_RUN per run", async () => {
  const store = new MemStore();
  store.searches = [{ id: "s1", query: "polo", maxPrice: null }];
  const many = Array.from({ length: 20 }, (_, i) => listing({ externalId: `h${i}`, price: 20, shipping: 0 }));
  const bigMarket = Array.from(
    { length: 45 },
    (_, i) => listing({ externalId: `b${i}`, price: 56, listedAt: "2026-11-28T12:00:00Z" }),
  );
  let call = 0;
  let details = 0;
  const { s } = sources({
    search: () => Promise.resolve(call++ === 0 ? bigMarket : [...bigMarket, ...many]),
    detail: () => {
      details++;
      return Promise.resolve({ description: "x", imageUrls: [] });
    },
  });
  await runScan(store, s, now);
  const r = await runScan(store, s, now);
  assertEquals(r.deals, 20);
  assertEquals(details, MAX_DETAILS_PER_RUN);
});

Deno.test("at most MAX_NOTIFY_PER_RUN messages per run, the rest follow later", async () => {
  const store = new MemStore();
  store.searches = [{ id: "s1", query: "polo", maxPrice: null }];
  const many = Array.from({ length: 8 }, (_, i) => listing({ externalId: `h${i}`, price: 20, shipping: 0 }));
  let call = 0;
  const { s, sent } = sources({ search: () => Promise.resolve(call++ === 0 ? market : [...market, ...many]) });
  await runScan(store, s, now);
  const r2 = await runScan(store, s, now);
  assertEquals(r2.notified, MAX_NOTIFY_PER_RUN);
  const r3 = await runScan(store, s, now);
  assertEquals(r3.notified, 8 - MAX_NOTIFY_PER_RUN);
  assertEquals(sent.length, 8);
});

Deno.test("deals with a warning are kept but not sent to Telegram", async () => {
  const store = new MemStore();
  // Low notify threshold so the warned deal is in the queue and the warning rule is what keeps it quiet.
  store.loadSettings = () => Promise.resolve({ ...settings, notifyScore: 0 });
  store.searches = [{ id: "s1", query: "polo", maxPrice: null }];
  const fake = listing({ externalId: "fake", title: "Polo Ralph Lauren Hoodie Replica L", price: 20, shipping: 0 });
  let call = 0;
  const { s, sent } = sources({ search: () => Promise.resolve(call++ === 0 ? market : [...market, fake, hot]) });
  await runScan(store, s, now);
  await runScan(store, s, now);
  assertEquals(sent, ["DLhot"]);
  assertEquals(store.deals.get("DLfake")?.notified, true);
});

Deno.test("follows one new garment per search and checks it after the sell window", async () => {
  const store = new MemStore();
  store.searches = [{ id: "s1", query: "polo", maxPrice: 60 }];
  const gone: string[] = [];
  const { s } = sources({
    isGone: (id) => {
      gone.push(id);
      return Promise.resolve(id === "m0");
    },
  });
  await runScan(store, s, now);
  assertEquals(store.obs.filter((o) => o.tracked).map((o) => o.externalId), ["m0"]);
  // Too early: nothing is checked yet.
  assertEquals((await runScan(store, s, new Date(now.getTime() + 3 * 864e5))).checked, 0);
  const later = await runScan(store, s, new Date(now.getTime() + 5 * 864e5));
  assertEquals(later.checked, 1);
  assertEquals(gone, ["m0"]);
  assertEquals(store.obs.find((o) => o.externalId === "m0")!.sold, true);
});

Deno.test("an eBay error while checking leaves the sample out and is reported", async () => {
  const store = new MemStore();
  store.searches = [{ id: "s1", query: "polo", maxPrice: 60 }];
  const { s } = sources({ isGone: () => Promise.reject(new Error("ebay 500")) });
  await runScan(store, s, now);
  const r = await runScan(store, s, new Date(now.getTime() + 5 * 864e5));
  assertEquals(r.checked, 1);
  assertEquals(r.errors, ["check m0: ebay 500"]);
  assertEquals(store.obs.find((o) => o.externalId === "m0")!.sold, null);
});

Deno.test("checks per run are capped", async () => {
  const store = new MemStore();
  store.searches = [{ id: "s1", query: "polo", maxPrice: 60 }];
  for (let i = 0; i < MAX_CHECKS_PER_RUN + 5; i++) {
    store.obs.push({
      id: `X${i}`, searchId: "s1", externalId: `x${i}`, price: 50, kind: "hoodie", tracked: true,
      observedAt: new Date(now.getTime() - 10 * 864e5),
    });
  }
  const { s } = sources();
  assertEquals((await runScan(store, s, now)).checked, MAX_CHECKS_PER_RUN);
});
