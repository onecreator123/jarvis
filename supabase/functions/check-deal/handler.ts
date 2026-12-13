import { checkListing, type ManualCheck, parseVintedUrl } from "../_shared/manual.ts";
import type { Comp, NormalizedListing, Settings } from "../_shared/types.ts";
import { fastRate, type SellSample, sellRates } from "../_shared/velocity.ts";

export interface CheckDeps {
  /** True when the request carries a logged-in user's token. */
  authorized(req: Request): Promise<boolean>;
  loadSettings(): Promise<Settings>;
  observedPrices(searchId: string, now: Date): Promise<Comp[]>;
  /** Followed listings of this search and whether they sold within a few days. */
  sellSamples(searchId: string): Promise<SellSample[]>;
  /** The same for all searches, to know the average speed. */
  allSellSamples(): Promise<SellSample[]>;
  /** Stores the listing and its deal (without a Telegram message) and returns the deal id. */
  save(searchId: string, listing: NormalizedListing, check: ManualCheck, now: Date): Promise<string>;
}

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const json = (body: unknown, status = 200) => Response.json(body, { status, headers: CORS });
const fail = (error: string, status = 400) => json({ error }, status);

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function money(v: unknown): number | null {
  const n = typeof v === "number" ? v : typeof v === "string" ? Number(v.replace(",", ".")) : NaN;
  return Number.isFinite(n) && n >= 0 && n < 100000 ? Math.round(n * 100) / 100 : null;
}

export function createHandler(deps: CheckDeps, clock: () => Date = () => new Date()) {
  return async (req: Request): Promise<Response> => {
    if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
    if (req.method !== "POST") return fail("method not allowed", 405);
    if (!(await deps.authorized(req))) return fail("Bitte neu einloggen.", 401);

    // deno-lint-ignore no-explicit-any
    let b: any;
    try {
      b = await req.json();
    } catch {
      return fail("Ungültige Anfrage.");
    }
    const link = parseVintedUrl(String(b?.url ?? ""));
    if (!link) return fail("Das ist kein Vinted-Artikel-Link. Er sieht so aus: vinted.de/items/1234…");
    const title = String(b?.title ?? "").trim().slice(0, 200);
    if (!title) return fail("Bitte gib einen Titel ein, z. B. „Polo Ralph Lauren Hoodie L“.");
    const price = money(b?.price);
    if (price === null || price === 0) return fail("Bitte gib den Preis in Euro ein.");
    const shipping = b?.shipping === null || b?.shipping === undefined || b?.shipping === "" ? null : money(b.shipping);
    if (shipping === null && !(b?.shipping === null || b?.shipping === undefined || b?.shipping === "")) {
      return fail("Der Versand muss eine Zahl sein.");
    }
    const searchId = String(b?.searchId ?? "");
    if (!UUID.test(searchId)) return fail("Bitte wähle eine Vergleichssuche aus.");

    const now = clock();
    const listing: NormalizedListing = {
      platform: "vinted",
      externalId: link.externalId,
      title,
      brand: null,
      size: typeof b?.size === "string" && b.size.trim() ? b.size.trim().slice(0, 20) : null,
      condition: null,
      price,
      shipping,
      currency: "EUR",
      url: link.url,
      imageUrls: [],
      listedAt: null,
      sellerFeedbackCount: null,
    };
    const [settings, prices, samples, all] = await Promise.all([
      deps.loadSettings(),
      deps.observedPrices(searchId, now),
      deps.sellSamples(searchId),
      deps.allSellSamples(),
    ]);
    const result = checkListing({
      listing, comps: prices, sellRates: sellRates(samples), fastRate: fastRate(all), settings, now,
    });
    if (b?.save !== true) return json({ result });
    if (result.marketValue === null) return fail("Ohne Vergleichspreise kann Jarvis den Deal nicht speichern.");
    const dealId = await deps.save(searchId, listing, result, now);
    return json({ result, dealId });
  };
}
