export type Platform = "ebay" | "vinted" | "kleinanzeigen";

export interface NormalizedListing {
  platform: Platform;
  externalId: string;
  title: string;
  brand: string | null;
  size: string | null;
  condition: string | null;
  price: number;
  shipping: number | null;
  currency: string;
  url: string;
  imageUrls: string[];
  listedAt: string | null;
  sellerFeedbackCount: number | null;
}

/** One observed market price and the kind of garment it was for. */
export interface Comp {
  price: number;
  kind: string | null;
}

export interface Fees {
  buyerFee: number;
  buyerFeePct: number;
  sellFeePct: number;
  shippingSell: number;
}

export interface Settings {
  fees: Record<Platform, Fees>;
  defaultShippingBuy: number;
  minMarginEur: number;
  minScore: number;
  notifyScore: number;
}

export interface DealResult {
  listing: NormalizedListing;
  marketValue: number;
  marginEur: number;
  marginPct: number;
  score: number;
  compsCount: number;
  confidence: number;
  warnings: string[];
  /** Share of this kind gone within a few days (see velocity.ts), null while unknown. */
  sellRate: number | null;
}
