export type Platform = "ebay" | "vinted" | "kleinanzeigen";

export const PLATFORM_LABEL: Record<Platform, string> = {
  ebay: "eBay",
  vinted: "Vinted",
  kleinanzeigen: "Kleinanzeigen",
};

export interface Listing {
  id: string;
  platform: Platform;
  title: string;
  size: string | null;
  condition: string | null;
  price: number;
  shipping: number | null;
  url: string;
  imageUrls: string[];
  description: string | null;
  listedAt: string | null;
}

export interface Deal {
  id: string;
  marketValue: number;
  marginEur: number;
  marginPct: number;
  score: number;
  compsCount: number;
  warnings: string[];
  /** Share of this kind sold within a few days, null while Jarvis is still measuring. */
  sellRate: number | null;
  createdAt: string;
  listing: Listing;
}

export interface Purchase {
  id: string;
  listingId: string | null;
  title: string;
  brand: string | null;
  size: string | null;
  condition: string | null;
  measurements: string | null;
  buyPrice: number;
  targetPrice: number | null;
  imageUrl: string | null;
  url: string | null;
  soldPrice: number | null;
  soldAt: string | null;
  createdAt: string;
}

export interface Search {
  id: string;
  query: string;
  maxPrice: number | null;
  active: boolean;
}

export interface Fees {
  buyerFee: number;
  buyerFeePct: number;
  sellFeePct: number;
  shippingSell: number;
}

export interface AppSettings {
  fees: Record<Platform, Fees>;
  defaultShippingBuy: number;
  minMarginEur: number;
  minScore: number;
  notifyScore: number;
}

export type ThresholdKey = "min_margin_eur" | "min_score" | "notify_score";

export interface DealFilter {
  minMargin: number;
  platform: Platform | null;
}

/** What Toni types in on "Vinted-Deal prüfen"; numbers stay text so "25,50" works. */
export interface CheckInput {
  url: string;
  title: string;
  price: string;
  shipping: string;
  size: string;
  searchId: string;
}

export interface CheckResult {
  marketValue: number | null;
  compsCount: number;
  marginEur: number | null;
  marginPct: number | null;
  score: number | null;
  warnings: string[];
  sellRate: number | null;
  /** Meets the same thresholds as automatically found deals. */
  worthIt: boolean;
}

/** Everything the screens need. Implemented by Supabase, or by demo data when no backend is configured. */
export interface DataSource {
  readonly demo: boolean;
  signIn(email: string, password: string): Promise<void>;
  signOut(): Promise<void>;
  hasSession(): Promise<boolean>;
  listDeals(f: DealFilter): Promise<Deal[]>;
  getDeal(id: string): Promise<Deal | null>;
  dismissDeal(id: string): Promise<void>;
  markPurchased(deal: Deal): Promise<Purchase>;
  listPurchases(): Promise<Purchase[]>;
  updatePurchase(id: string, patch: Partial<Pick<Purchase, "measurements" | "soldPrice" | "soldAt">>): Promise<void>;
  listSearches(): Promise<Search[]>;
  addSearch(query: string, maxPrice: number | null): Promise<void>;
  setSearchActive(id: string, active: boolean): Promise<void>;
  deleteSearch(id: string): Promise<void>;
  getSettings(): Promise<AppSettings>;
  setThreshold(key: ThresholdKey, value: number): Promise<void>;
  /** Rates a Vinted listing against the comps of one search. */
  checkDeal(input: CheckInput): Promise<CheckResult>;
  /** Saves a checked listing as a deal and returns the deal id. */
  saveCheckedDeal(input: CheckInput): Promise<string>;
}
