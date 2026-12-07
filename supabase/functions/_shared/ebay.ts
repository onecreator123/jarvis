import type { NormalizedListing } from "./types.ts";

const API = "https://api.ebay.com";
/** A hanging connection must not eat the Edge Function's whole run time. */
const TIMEOUT_MS = 10_000;
/** eBay.de "Kleidung & Accessoires", so "supreme" finds no books, cards or copy paper. */
export const CLOTHING_CATEGORY = "11450";
const SIZE_PATTERN = /\b(XXS|XS|S|M|L|XL|XXL|XXXL)\b/;

// deno-lint-ignore no-explicit-any
type Raw = any;

function num(v: unknown): number | null {
  const n = typeof v === "string" ? Number(v) : typeof v === "number" ? v : NaN;
  return Number.isFinite(n) ? n : null;
}

export function mapItemSummary(raw: Raw): NormalizedListing | null {
  if (!raw || typeof raw.itemId !== "string" || typeof raw.title !== "string") return null;
  const price = num(raw.price?.value);
  if (price === null || price <= 0 || raw.price?.currency !== "EUR") return null;
  const imageUrls = [raw.image?.imageUrl, ...(raw.additionalImages ?? []).map((i: Raw) => i?.imageUrl)]
    .filter((u): u is string => typeof u === "string");
  return {
    platform: "ebay",
    externalId: raw.itemId,
    title: raw.title,
    brand: null,
    size: raw.title.match(SIZE_PATTERN)?.[1] ?? null,
    condition: raw.condition ?? null,
    price,
    shipping: num(raw.shippingOptions?.[0]?.shippingCost?.value),
    currency: "EUR",
    url: raw.itemWebUrl,
    imageUrls,
    listedAt: raw.itemCreationDate ?? null,
    sellerFeedbackCount: num(raw.seller?.feedbackScore),
  };
}

async function ok(res: Response): Promise<Raw> {
  if (!res.ok) throw new Error(`ebay ${res.status}`);
  return await res.json();
}

export async function getAppToken(
  clientId: string,
  clientSecret: string,
  fetchFn: typeof fetch = fetch,
): Promise<string> {
  const body = new URLSearchParams({
    grant_type: "client_credentials",
    scope: "https://api.ebay.com/oauth/api_scope",
  });
  const data = await ok(
    await fetchFn(`${API}/identity/v1/oauth2/token`, {
      method: "POST",
      signal: AbortSignal.timeout(TIMEOUT_MS),
      headers: {
        Authorization: "Basic " + btoa(`${clientId}:${clientSecret}`),
        "Content-Type": "application/x-www-form-urlencoded",
      },
      body: body.toString(),
    }),
  );
  return data.access_token;
}

const headers = (token: string) => ({ Authorization: `Bearer ${token}`, "X-EBAY-C-MARKETPLACE-ID": "EBAY_DE" });

export async function searchItems(
  token: string,
  query: string,
  maxPrice: number | null,
  fetchFn: typeof fetch = fetch,
): Promise<NormalizedListing[]> {
  // Used items only: Toni resells second-hand, so new-with-tags prices would inflate the market value.
  const filter = "buyingOptions:{FIXED_PRICE},conditions:{USED}" + (maxPrice !== null ? `,price:[..${maxPrice}],priceCurrency:EUR` : "");
  const u = new URL(`${API}/buy/browse/v1/item_summary/search`);
  u.searchParams.set("q", query);
  u.searchParams.set("sort", "newlyListed");
  u.searchParams.set("limit", "200");
  u.searchParams.set("category_ids", CLOTHING_CATEGORY);
  u.searchParams.set("filter", filter);
  const data = await ok(
    await fetchFn(u.toString(), { headers: headers(token), signal: AbortSignal.timeout(TIMEOUT_MS) }),
  );
  return ((data.itemSummaries ?? []) as Raw[]).map(mapItemSummary).filter((l): l is NormalizedListing => l !== null);
}

export async function getItemDescription(
  token: string,
  itemId: string,
  fetchFn: typeof fetch = fetch,
): Promise<{ description: string | null; imageUrls: string[] }> {
  const data = await ok(
    await fetchFn(`${API}/buy/browse/v1/item/${encodeURIComponent(itemId)}`, {
      headers: headers(token),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    }),
  );
  const imageUrls = [data.image?.imageUrl, ...(data.additionalImages ?? []).map((i: Raw) => i?.imageUrl)]
    .filter((u): u is string => typeof u === "string");
  return { description: data.description ?? data.shortDescription ?? null, imageUrls };
}

/**
 * True when the listing is gone from eBay (sold or ended). eBay answers 404 for ended listings; a listing that is
 * still shown can also be sold out or past its end date.
 */
export async function isItemGone(
  token: string,
  itemId: string,
  now: Date = new Date(),
  fetchFn: typeof fetch = fetch,
): Promise<boolean> {
  const res = await fetchFn(`${API}/buy/browse/v1/item/${encodeURIComponent(itemId)}?fieldgroups=COMPACT`, {
    headers: headers(token),
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  if (res.status === 404 || res.status === 410) {
    await res.body?.cancel();
    return true;
  }
  const data = await ok(res);
  if (data.estimatedAvailabilities?.[0]?.estimatedAvailabilityStatus === "OUT_OF_STOCK") return true;
  const end = typeof data.itemEndDate === "string" ? Date.parse(data.itemEndDate) : NaN;
  return Number.isFinite(end) && end <= now.getTime();
}
