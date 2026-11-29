import type { Deal, Purchase } from "./types";

/** What a purchase row looks like when Toni presses "Gekauft" on a deal. */
export function purchaseFromDeal(d: Deal): Omit<Purchase, "id" | "createdAt"> {
  return {
    listingId: d.listing.id,
    title: d.listing.title,
    brand: null,
    size: d.listing.size,
    condition: d.listing.condition,
    measurements: null,
    buyPrice: Math.round((d.listing.price + (d.listing.shipping ?? 0)) * 100) / 100,
    targetPrice: d.marketValue,
    imageUrl: d.listing.imageUrls[0] ?? null,
    url: d.listing.url,
    soldPrice: null,
    soldAt: null,
  };
}

export function purchaseTotals(ps: Purchase[]) {
  const invested = ps.reduce((s, p) => s + p.buyPrice, 0);
  const sold = ps.filter((p) => p.soldPrice !== null);
  const revenue = sold.reduce((s, p) => s + (p.soldPrice ?? 0), 0);
  const profit = sold.reduce((s, p) => s + (p.soldPrice ?? 0) - p.buyPrice, 0);
  return { invested, revenue, profit, soldCount: sold.length };
}
