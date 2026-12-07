import { purchaseFromDeal, purchaseTotals } from "../purchase";
import type { Deal, Purchase } from "../types";

const deal: Deal = {
  id: "d1", marketValue: 56, marginEur: 21.02, marginPct: 0.7, score: 67, compsCount: 12, warnings: [], sellRate: null,
  createdAt: "2026-11-29T12:00:00Z",
  listing: {
    id: "l1", platform: "ebay", title: "Polo Hoodie", size: "L", condition: "Gebraucht", price: 25, shipping: 4.99,
    url: "https://ebay.de/itm/1", imageUrls: ["https://img/1.jpg"], description: null, listedAt: null,
  },
};

test("purchase buy price includes shipping, target is market value", () => {
  const p = purchaseFromDeal(deal);
  expect(p.buyPrice).toBe(29.99);
  expect(p.targetPrice).toBe(56);
  expect(p.imageUrl).toBe("https://img/1.jpg");
});

test("totals count profit only for sold items", () => {
  const base = { ...purchaseFromDeal(deal), id: "p", createdAt: "" } as Purchase;
  const t = purchaseTotals([{ ...base, soldPrice: 50 }, { ...base }]);
  expect(t.invested).toBeCloseTo(59.98);
  expect(t.revenue).toBe(50);
  expect(t.profit).toBeCloseTo(20.01);
  expect(t.soldCount).toBe(1);
});
