# Jarvis Phase 1 (eBay-Deals, Gekauft-Liste, Telegram) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Eine kostenlose Jarvis-App (Webseite für Handy und PC), die regelmäßig eBay nach Klamotten-Deals durchsucht, sie nach Marge bewertet, gute Deals per Telegram meldet und gekaufte Artikel mit fertigem Inseratstext speichert.

**Architecture:** Alles Serverseitige läuft im kostenlosen Supabase-Tarif: Postgres-Datenbank mit Login und Row Level Security, eine Edge Function `scan`, die per `pg_cron` alle 10 Minuten läuft, und eine Edge Function für eBays Pflicht-Löschmeldungen. Die reine Rechenlogik (Marktwert, Marge, Score, Warnungen, eBay-Mapping, Telegram-Text) liegt abhängigkeitsfrei in `supabase/functions/_shared/` und ist mit `deno test` getestet. Die Oberfläche ist eine Expo-App (expo-router, TypeScript), die als statische Webseite auf Netlify veröffentlicht und auf dem Handy zum Startbildschirm hinzugefügt wird.

**Tech Stack:** Supabase (Postgres, Auth, Edge Functions/Deno, pg_cron, pg_net), eBay Browse API, Telegram Bot API, Expo + expo-router + TypeScript, @supabase/supabase-js, jest-expo, Netlify.

**Spec:** [eBay-Jarvis – Design](https://claude.ai/artifact/5aq9TLrcDCuxF5zpgmGCYW) (Claude Doc, freigegeben von Toni am 2026-11-29)

**Nicht in diesem Plan (eigene Pläne danach):** Vinted- und Kleinanzeigen-Sammler (Design-Schritt 5), Trend-Marken (Schritt 6), echte Handy-App (Schritt 7). Der Trends-Reiter ist hier nur ein Platzhalter.

## Global Constraints

- Laufende Kosten 0 € im Monat: nur kostenlose Tarife (Supabase Free, Netlify Free, Telegram). Keine bezahlten APIs, keine KI-Aufrufe.
- Kein automatisches Kaufen, kein Anschreiben von Verkäufern, kein automatisches Einstellen von Inseraten.
- API-Schlüssel (eBay, Telegram, Supabase service role) nur als Supabase-Secrets bzw. `.env`, nie im Repo und nie in der App. In der App nur `EXPO_PUBLIC_SUPABASE_URL` und `EXPO_PUBLIC_SUPABASE_ANON_KEY`.
- Keine personenbezogenen Verkäuferdaten speichern (kein Verkäufername); nur Bewertungsanzahl als Zahl.
- Marge = (Marktwert − Verkaufsgebühr − Versand Verkauf) − (Kaufpreis + Käufergebühr + Versand Einkauf).
- Marktwert = Median der Vergleichspreise nach Ausreißer-Entfernung (1,5 × IQR); unter 5 Vergleichen gilt er als „unsicher“.
- Score 0–100 aus Marge €, Marge %, Sicherheit, Verkaufsgeschwindigkeit, Alter der Anzeige; Warnsignale senken ihn.
- Gebühren und Schwellen liegen in der Tabelle `settings`, nicht im Code.
- Oberflächentexte auf Deutsch, Beträge als „25,00 €“ (de-DE).
- Login nur für Toni; alle Tabellen nur für eingeloggte Nutzer lesbar.
- Supabase-Speicher klein halten: Angebote ohne Deal und Preisbeobachtungen älter als 30 Tage werden täglich gelöscht.

## Review Focus

1. **eBay liefert Angebote ohne Versandkosten oder mit „Abholung“** → Versand Einkauf gilt dann als `settings.default_shipping_buy`, das Angebot fliegt nicht raus. Test in Task 4.
2. **Eine Suche hat weniger als 5 Vergleichspreise** (z. B. seltene Marke) → Deal wird trotzdem gezeigt, aber mit `confidence < 1` und Warnung „Marktwert unsicher“. Test in Task 3.
3. **eBay oder Telegram ist kurz nicht erreichbar oder liefert 429** → `scan` bricht für diese Suche ab, loggt, macht mit der nächsten weiter und markiert nicht gesendete Deals nicht als `notified`. Test in Task 6.
4. **Derselbe Artikel taucht bei mehreren Läufen wieder auf** → kein doppelter Deal, keine zweite Telegram-Nachricht. Test in Task 6.
5. **Ein Angebot kostet mehr als der Marktwert oder hat Preis 0 €** → keine negative/unsinnige Marge im Feed; Preis 0 wird verworfen. Test in Task 2 und Task 6.

---

## Voraussetzungen (macht Toni mit Claudes Anleitung, vor Task 1)

- GitHub-Konto, mit Claude verbunden; leeres privates Repository `jarvis`.
- Supabase-Konto + Projekt `jarvis` (Region Frankfurt). Projekt-URL, anon key, service role key.
- eBay-Developer-Konto, Produktions-Keyset (Client ID, Client Secret).
- Telegram: Bot über @BotFather anlegen (Token), Bot anschreiben, Chat-ID ermitteln.
- Netlify-Konto (Login mit GitHub).

## Dateistruktur

```
jarvis/
  supabase/
    migrations/
      20261129000001_schema.sql        Tabellen, RLS, Standard-Settings
      20261129000002_cron.sql          pg_cron: scan alle 10 Min., cleanup täglich
    functions/
      _shared/
        types.ts                       NormalizedListing, Settings, DealResult
        pricing.ts                     robustMedian, computeMargin
        scoring.ts                     detectWarnings, scoreDeal
        ebay.ts                        getAppToken, searchItems, mapItemSummary
        telegram.ts                    formatDealMessage, sendDealMessage
        evaluate.ts                    evaluateListings (reine Orchestrierungslogik)
        *_test.ts                      Deno-Tests je Modul
        fixtures/ebay_search.json      echte, gekürzte Browse-API-Antwort
      scan/index.ts                    Edge Function: holt, bewertet, speichert, meldet
      ebay-account-deletion/index.ts   Edge Function: eBay-Pflichtendpunkt
  app/                                 Expo-Projekt
    app/_layout.tsx                    Auth-Gate
    app/login.tsx
    app/(tabs)/_layout.tsx             4 Reiter
    app/(tabs)/index.tsx               Deals
    app/(tabs)/trends.tsx              Platzhalter
    app/(tabs)/purchased.tsx           Gekauft
    app/(tabs)/settings.tsx            Suchaufträge + Schwellen
    app/deal/[id].tsx                  Deal-Detail
    lib/supabase.ts
    lib/format.ts                      formatEuro, formatAge
    lib/listingText.ts                 buildListingText
    lib/__tests__/*.test.ts
  netlify.toml
  .env.example
  docs/superpowers/plans/2026-11-29-jarvis-phase1.md   (diese Datei)
```

## Gemeinsame Typen (`supabase/functions/_shared/types.ts`, in Task 2 angelegt)

```ts
export type Platform = "ebay" | "vinted" | "kleinanzeigen";
export interface NormalizedListing {
  platform: Platform; externalId: string; title: string;
  brand: string | null; size: string | null; condition: string | null;
  price: number; shipping: number | null; currency: string;
  url: string; imageUrls: string[]; listedAt: string | null;
  sellerFeedbackCount: number | null;
}
export interface Fees { buyerFee: number; buyerFeePct: number; sellFeePct: number; shippingSell: number; }
export interface Settings {
  fees: Record<Platform, Fees>;
  defaultShippingBuy: number;      // 4.99
  minMarginEur: number;            // 10
  minScore: number;                // 50
  notifyScore: number;             // 75
}
export interface DealResult {
  listing: NormalizedListing; marketValue: number; marginEur: number; marginPct: number;
  score: number; compsCount: number; confidence: number; warnings: string[];
}
```

---

### Task 1: Repo, Datenbank-Schema, RLS

**Files:**
- Create: `supabase/config.toml` (via `supabase init`), `supabase/migrations/20261129000001_schema.sql`, `.env.example`, `.gitignore`, `README.md`

**Interfaces:**
- Produces: Tabellen `searches(id uuid pk, query text, max_price numeric, active bool default true, created_at)`, `listings(id uuid pk, platform text, external_id text, search_id uuid, title, brand, size, condition, price numeric, shipping numeric null, currency, url, image_urls text[], description text null, seller_feedback_count int null, listed_at timestamptz null, seen_at timestamptz, unique(platform, external_id))`, `price_observations(id, search_id, platform, external_id, price, observed_at)`, `deals(id, listing_id uuid unique references listings on delete cascade, market_value, margin_eur, margin_pct, score int, comps_count int, warnings text[], notified bool default false, dismissed bool default false, created_at)`, `purchases(id, listing_id uuid null, title, brand, size, condition, buy_price, target_price, image_url, url, sold_price null, sold_at null, created_at)`, `settings(key text pk, value jsonb)`.

- [ ] **Step 1:** `supabase init`, `supabase link --project-ref <ref>`, `.gitignore` mit `.env`, `node_modules`, `.expo`, `dist`.
- [ ] **Step 2:** Migration schreiben: Tabellen oben; `alter table … enable row level security` auf allen; je Tabelle Policy `for all to authenticated using (true) with check (true)`; Indizes `listings(search_id, seen_at)`, `price_observations(search_id, observed_at)`, `deals(score desc)`. Settings-Seed:
  `fees` = `{"ebay":{"buyerFee":0,"buyerFeePct":0,"sellFeePct":0,"shippingSell":4.99},"vinted":{"buyerFee":0.70,"buyerFeePct":0.05,"sellFeePct":0,"shippingSell":4.99},"kleinanzeigen":{"buyerFee":0,"buyerFeePct":0,"sellFeePct":0,"shippingSell":4.99}}`, `default_shipping_buy`=4.99, `min_margin_eur`=10, `min_score`=50, `notify_score`=75. Gebühren vor dem Push mit den aktuellen Gebührenseiten von eBay.de und Vinted.de abgleichen und Abweichungen hier eintragen.
- [ ] **Step 3:** `supabase db push`. Expected: beide Migrationen ohne Fehler.
- [ ] **Step 4:** Prüfen mit anon key ohne Login: `curl "$SUPABASE_URL/rest/v1/deals" -H "apikey: $ANON"` → `[]` (RLS blockt). Mit service key: `select key from settings` → 5 Zeilen.
- [ ] **Step 5:** Toni-Nutzer im Supabase-Dashboard anlegen (Auth → Add user), öffentliche Registrierung in Auth-Einstellungen abschalten.
- [ ] **Step 6:** Commit `feat: database schema with RLS and default settings`.

### Task 2: Marktwert und Marge (`pricing.ts`)

**Files:** Create `supabase/functions/_shared/types.ts`, `pricing.ts`, `pricing_test.ts`

**Interfaces:**
- Produces: `robustMedian(prices: number[]): { median: number | null; n: number }` (n = Anzahl nach Ausreißer-Filter); `computeMargin(a: { buyPrice: number; shippingBuy: number; marketValue: number; fees: Fees }): { marginEur: number; marginPct: number }` (auf 2 Nachkommastellen gerundet).

- [ ] **Step 1: Failing tests**

```ts
Deno.test("robustMedian removes outliers", () => {
  assertEquals(robustMedian([40, 50, 55, 56, 57, 60, 200]), { median: 55.5, n: 6 });
});
Deno.test("robustMedian ignores non-positive and empty", () => {
  assertEquals(robustMedian([0, -5]), { median: null, n: 0 });
  assertEquals(robustMedian([30]), { median: 30, n: 1 });
});
Deno.test("computeMargin polo example", () => {
  const fees = { buyerFee: 0, buyerFeePct: 0, sellFeePct: 0, shippingSell: 4.99 };
  assertEquals(computeMargin({ buyPrice: 25, shippingBuy: 4.99, marketValue: 56, fees }),
    { marginEur: 21.02, marginPct: 0.7 });
});
Deno.test("computeMargin with vinted buyer fee", () => {
  const fees = { buyerFee: 0.70, buyerFeePct: 0.05, sellFeePct: 0, shippingSell: 4.99 };
  // kosten = 25 + 0.70 + 1.25 + 4.99 = 31.94; erloes = 51.01
  assertEquals(computeMargin({ buyPrice: 25, shippingBuy: 4.99, marketValue: 56, fees }),
    { marginEur: 19.07, marginPct: 0.6 });
});
```

- [ ] **Step 2:** `deno test supabase/functions/_shared/pricing_test.ts` → FAIL (nicht definiert).
- [ ] **Step 3:** Implementieren. Quartile: sortieren, `q1 = s[floor(n*0.25)]`, `q3 = s[floor(n*0.75)]`, behalten was in `[q1 − 1.5·IQR, q3 + 1.5·IQR]` liegt; Filter nur ab n ≥ 4. `marginPct = marginEur / kosten`, auf 2 Nachkommastellen.
- [ ] **Step 4:** Tests → PASS.
- [ ] **Step 5:** Commit `feat: market value and margin calculation`.

### Task 3: Warnungen und Score (`scoring.ts`)

**Files:** Create `supabase/functions/_shared/scoring.ts`, `scoring_test.ts`

**Interfaces:**
- Consumes: `Settings`, `DealResult` aus `types.ts`
- Produces: `detectWarnings(a: { title: string; price: number; marketValue: number; compsCount: number; sellerFeedbackCount: number | null }): string[]`; `scoreDeal(a: { marginEur: number; marginPct: number; compsCount: number; velocity: number; ageMinutes: number; warnings: string[] }): { score: number; confidence: number }`

Warnungstexte (exakt, erscheinen in der App):
- „Mögliche Fälschung“ bei Titel (case-insensitive) mit `replica`, `1:1`, `inspired`, `fake`, `nachgemacht`, `style`
- „Preis verdächtig niedrig“ wenn `price < 0.3 * marketValue`
- „Marktwert unsicher“ wenn `compsCount < 5`
- „Neuer Verkäufer“ wenn `sellerFeedbackCount !== null && sellerFeedbackCount < 5`

Score-Formel (algorithmisch festgelegt):

```ts
const clamp = (x: number) => Math.max(0, Math.min(1, x));
const confidence = clamp(compsCount / 15);
const fresh = clamp(1 - ageMinutes / 1440);
let s = 100 * (0.35 * clamp(marginEur / 40) + 0.25 * clamp(marginPct) + 0.2 * confidence + 0.1 * clamp(velocity) + 0.1 * fresh);
s -= 15 * warnings.length;
score = Math.round(Math.max(0, Math.min(100, s)));
```

- [ ] **Step 1: Failing tests**

```ts
Deno.test("score polo example", () => {
  // 0.35*0.5255 + 0.25*0.7 + 0.2*0.8 + 0.1*0.5 + 0.1*(1-10/1440)
  assertEquals(scoreDeal({ marginEur: 21.02, marginPct: 0.7, compsCount: 12, velocity: 0.5, ageMinutes: 10, warnings: [] }),
    { score: 67, confidence: 0.8 });
});
Deno.test("warnings lower score and clamp at 0", () => {
  assertEquals(scoreDeal({ marginEur: 5, marginPct: 0.1, compsCount: 2, velocity: 0, ageMinutes: 2000,
    warnings: ["a", "b", "c"] }).score, 0);
});
Deno.test("detectWarnings fake keyword and few comps", () => {
  assertEquals(detectWarnings({ title: "Ralph Lauren Hoodie 1:1", price: 25, marketValue: 56, compsCount: 3, sellerFeedbackCount: 100 }),
    ["Mögliche Fälschung", "Marktwert unsicher"]);
});
Deno.test("detectWarnings suspicious price and new seller", () => {
  assertEquals(detectWarnings({ title: "Stone Island Jacke", price: 10, marketValue: 120, compsCount: 10, sellerFeedbackCount: 0 }),
    ["Preis verdächtig niedrig", "Neuer Verkäufer"]);
});
```

- [ ] **Step 2:** Tests → FAIL. **Step 3:** Implementieren (Reihenfolge der Warnungen wie in der Liste oben). **Step 4:** Tests → PASS.
- [ ] **Step 5:** Commit `feat: deal warnings and score`.

### Task 4: eBay-Anbindung (`ebay.ts`)

**Files:** Create `supabase/functions/_shared/ebay.ts`, `ebay_test.ts`, `fixtures/ebay_search.json`

**Interfaces:**
- Produces: `getAppToken(clientId: string, clientSecret: string, fetchFn = fetch): Promise<string>`; `searchItems(token: string, query: string, maxPrice: number | null, fetchFn = fetch): Promise<NormalizedListing[]>`; `mapItemSummary(raw: unknown): NormalizedListing | null`; `getItemDescription(token: string, itemId: string, fetchFn = fetch): Promise<{ description: string | null; imageUrls: string[] }>`

Festgelegt:
- Token: `POST https://api.ebay.com/identity/v1/oauth2/token`, Basic-Auth `clientId:clientSecret`, Body `grant_type=client_credentials&scope=https://api.ebay.com/oauth/api_scope`.
- Suche: `GET https://api.ebay.com/buy/browse/v1/item_summary/search?q=<query>&sort=newlyListed&limit=200&filter=buyingOptions:{FIXED_PRICE},price:[..<maxPrice>],priceCurrency:EUR`, Header `X-EBAY-C-MARKETPLACE-ID: EBAY_DE`.
- Detail: `GET https://api.ebay.com/buy/browse/v1/item/<itemId>` → `description`, `image.imageUrl` + `additionalImages[].imageUrl`.
- Mapping: `itemId`→externalId, `itemWebUrl`→url, `price.value` (Zahl)→price, `shippingOptions[0].shippingCost.value`→shipping (fehlt → `null`), `condition`→condition, `image.imageUrl` + `additionalImages`→imageUrls, `itemCreationDate`→listedAt, `seller.feedbackScore`→sellerFeedbackCount. Marke/Größe in Phase 1 nicht aus Aspekten: `brand = null`, `size` per Regex aus dem Titel (`/\b(XXS|XS|S|M|L|XL|XXL|XXXL)\b/`), sonst `null`. Preis ≤ 0 oder Währung ≠ EUR → `null`.

- [ ] **Step 1:** Fixture anlegen: eine echte Antwort der Sandbox oder Produktion für `q=polo ralph lauren hoodie`, auf 3 Items gekürzt, eins davon ohne `shippingOptions`. Keine Verkäufernamen (`seller.username` entfernen).
- [ ] **Step 2: Failing tests**: `mapItemSummary` liefert für Item 1 die erwarteten Felder (Werte aus der Fixture), für das Item ohne Versand `shipping === null`, für ein Item mit `price.value: "0.00"` `null`; `getAppToken` mit Fake-`fetchFn` sendet die richtige URL, Header `Authorization: Basic <base64>` und gibt `access_token` zurück; `searchItems` mit Fake-`fetchFn` baut die URL mit `price:[..40]` und Header `EBAY_DE` und gibt 3 Listings zurück; Status 429 → wirft `Error("ebay 429")`.
- [ ] **Step 3:** Tests → FAIL. **Step 4:** Implementieren. **Step 5:** Tests → PASS.
- [ ] **Step 6:** Commit `feat: ebay browse api client`.

### Task 5: Telegram (`telegram.ts`)

**Files:** Create `supabase/functions/_shared/telegram.ts`, `telegram_test.ts`

**Interfaces:**
- Produces: `formatDealMessage(d: DealResult, appUrl: string, dealId: string): string`; `sendDealMessage(botToken: string, chatId: string, d: DealResult, text: string, fetchFn = fetch): Promise<void>` (wirft bei `ok: false`).

Nachrichtentext (exakt, HTML-Parse-Mode, Werte aus Polo-Beispiel):

```
🔥 <b>Polo Ralph Lauren Hoodie L</b>
Kauf 25,00 € → Verkauf ca. 56,00 €
Marge 21,02 € (70 %) · Score 67
⚠️ Marktwert unsicher
<a href="https://ebay.de/itm/1">Zur Anzeige</a> · <a href="https://jarvis.netlify.app/deal/abc">In Jarvis öffnen</a>
```
Die ⚠️-Zeile nur wenn Warnungen vorhanden (mehrere mit „, “ verbunden). Titel HTML-escaped.

- [ ] **Step 1: Failing tests**: exakter Text für obiges Beispiel mit einer Warnung; ohne Warnungen keine ⚠️-Zeile; `<` im Titel wird `&lt;`; `sendDealMessage` ruft `https://api.telegram.org/bot<token>/sendPhoto` mit `photo` = erstes Bild, `caption` = Text, `parse_mode: "HTML"`; ohne Bild `sendMessage`.
- [ ] **Step 2:** FAIL. **Step 3:** Implementieren (Euro mit `Intl.NumberFormat("de-DE", {style:"currency", currency:"EUR"})`). **Step 4:** PASS.
- [ ] **Step 5:** Commit `feat: telegram deal messages`.

### Task 6: Scan-Funktion und Zeitplan

**Files:** Create `supabase/functions/_shared/evaluate.ts`, `evaluate_test.ts`, `supabase/functions/scan/index.ts`, `supabase/migrations/20261129000002_cron.sql`

**Interfaces:**
- Consumes: alles aus Task 2–5.
- Produces: `evaluateListings(a: { listings: NormalizedListing[]; observedPrices: number[]; knownExternalIds: Set<string>; settings: Settings; now: Date }): DealResult[]` — nur neue Listings (nicht in `knownExternalIds`), Marktwert aus `robustMedian(observedPrices)`, `velocity = 0.5` (Phase 1 fest), Versand Einkauf `shipping ?? settings.defaultShippingBuy`; behält nur `marginEur >= minMarginEur && score >= minScore`; absteigend nach Score.

`scan/index.ts` Ablauf pro aktiver Suche (jede Suche in eigenem try/catch, Fehler loggen, weiter):
1. `searchItems` → Listings.
2. Preise aller Listings als `price_observations` einfügen.
3. Beobachtete Preise der Suche der letzten 14 Tage laden → `observedPrices`; bekannte `external_id`s der Suche laden.
4. `evaluateListings`; alle Listings `upsert` (onConflict `platform,external_id`, `seen_at = now`).
5. Für jeden Deal: `getItemDescription` (Beschreibung + alle Bilder) → Listing updaten → `deals` insert (onConflict `listing_id` ignore).
6. Deals mit `score >= notifyScore` und `notified = false`: `sendDealMessage`; erst nach Erfolg `notified = true`.
Absicherung: Header `Authorization: Bearer <SCAN_SECRET>` muss stimmen, sonst 401.

Cron-Migration: `pg_cron` + `pg_net` aktivieren; Job `jarvis-scan` `*/10 * * * *` ruft per `net.http_post` die Function mit `SCAN_SECRET` (aus Supabase Vault) auf; Job `jarvis-cleanup` `0 3 * * *`: `delete from price_observations where observed_at < now() - interval '30 days'; delete from listings l where seen_at < now() - interval '30 days' and not exists (select 1 from deals d where d.listing_id = l.id) and not exists (select 1 from purchases p where p.listing_id = l.id);`

- [ ] **Step 1: Failing tests** für `evaluateListings`: (a) Polo-Listing 25 € bei Beobachtungen `[52,55,56,56,57,58,60,54,55,56,57,59]` → 1 Deal, `marketValue 56`, `compsCount 12`; (b) dasselbe Listing mit `externalId` in `knownExternalIds` → `[]`; (c) Listing 70 € → `[]` (negative Marge); (d) Listing ohne Versand nutzt 4.99; (e) zwei Deals werden nach Score sortiert.
- [ ] **Step 2:** FAIL. **Step 3:** `evaluate.ts` implementieren. **Step 4:** PASS.
- [ ] **Step 5:** `scan/index.ts` schreiben. Secrets setzen: `supabase secrets set EBAY_CLIENT_ID=… EBAY_CLIENT_SECRET=… TELEGRAM_BOT_TOKEN=… TELEGRAM_CHAT_ID=… SCAN_SECRET=… APP_URL=…`.
- [ ] **Step 6:** `supabase functions deploy scan`; eine Suche `Polo Ralph Lauren Hoodie`, max 40 € einfügen; Function per `curl -X POST … -H "Authorization: Bearer $SCAN_SECRET"` aufrufen. Expected: HTTP 200, JSON `{searches:1, listings:>0, deals:n, notified:m}`; Zeilen in `listings` und `price_observations`. Zweiter Aufruf direkt danach: `deals` unverändert, keine neue Telegram-Nachricht. Ohne Header: 401.
- [ ] **Step 7:** Cron-Migration pushen; nach 10 Min. `select * from cron.job_run_details order by start_time desc limit 1` → `succeeded`.
- [ ] **Step 8:** Commit `feat: scheduled ebay scan with telegram alerts`.

### Task 7: eBay-Löschmeldungen (Pflicht für Produktions-Keys)

**Files:** Create `supabase/functions/ebay-account-deletion/index.ts`, `ebay-account-deletion/handler_test.ts`

Mit Skill `ebay-webhooks` umsetzen: `GET ?challenge_code=…` → `{"challengeResponse": sha256hex(challengeCode + verificationToken + endpointUrl)}`; `POST` mit `x-ebay-signature` prüfen und mit 204 bestätigen. Jarvis speichert keine eBay-Nutzerdaten, also nichts zu löschen. Secrets `EBAY_VERIFICATION_TOKEN`, `EBAY_ENDPOINT_URL`.

- [ ] **Step 1: Failing test**: Challenge-Hash für `challengeCode="abc"`, `token="t"*32`, `endpoint="https://x.supabase.co/functions/v1/ebay-account-deletion"` gleich dem mit `crypto.subtle` erwarteten Hex-Wert.
- [ ] **Step 2:** FAIL. **Step 3:** Implementieren (`verify_jwt = false` für diese Function in `config.toml`). **Step 4:** PASS.
- [ ] **Step 5:** Deployen, URL + Token im eBay-Developer-Portal eintragen. Expected: eBay zeigt den Endpunkt als verifiziert.
- [ ] **Step 6:** Commit `feat: ebay marketplace account deletion endpoint`.

### Task 8: Expo-App, Login, Reiter, Veröffentlichung

**Files:** Create `app/` via `npx create-expo-app@latest app --template tabs`, dann `app/lib/supabase.ts`, `app/app/_layout.tsx`, `app/app/login.tsx`, `app/app/(tabs)/_layout.tsx`, `app/app/(tabs)/trends.tsx`, `netlify.toml`; Modify `app/app.json`

**Interfaces:**
- Produces: `supabase` Client aus `lib/supabase.ts` (Session in AsyncStorage bzw. localStorage); Routen `/`, `/trends`, `/purchased`, `/settings`, `/deal/[id]`, `/login`.

- [ ] **Step 1:** Projekt anlegen, Beispielinhalte entfernen, `@supabase/supabase-js`, `@react-native-async-storage/async-storage`, `expo-clipboard`, `jest-expo` installieren.
- [ ] **Step 2:** `app.json`: `name "Jarvis"`, `web.output "single"`, `web.name "Jarvis"`, `web.shortName "Jarvis"`, `web.display "standalone"`, `web.themeColor`, Icon. Damit kann die Seite auf iPhone und Android zum Startbildschirm hinzugefügt werden.
- [ ] **Step 3:** Login-Seite (E-Mail + Passwort, `signInWithPassword`, Fehlermeldung „E-Mail oder Passwort falsch“). Root-Layout leitet ohne Session nach `/login`.
- [ ] **Step 4:** Reiter: „Deals“, „Trends“, „Gekauft“, „Einstellungen“. Trends zeigt „Kommt bald: Hier siehst du, welche Marken gerade schnell verkauft werden.“ Gestaltung mit Skill `frontend-design` festlegen (klares, ruhiges Design; das war Tonis Hauptkritik am alten Jarvis).
- [ ] **Step 5:** `netlify.toml`: `base = "app"`, `command = "npx expo export -p web"`, `publish = "dist"`, Redirect `/* → /index.html 200`. Netlify-Site mit dem GitHub-Repo verbinden, Env `EXPO_PUBLIC_SUPABASE_URL`, `EXPO_PUBLIC_SUPABASE_ANON_KEY`.
- [ ] **Step 6:** Verifizieren: Netlify-Build grün; Seite öffnen → Login; mit Tonis Konto einloggen → 4 Reiter sichtbar. Playwright-Screenshot bei 390×844 und 1280×800, keine horizontale Scrollleiste.
- [ ] **Step 7:** Commit `feat: expo app shell with login and tabs`.

### Task 9: Deal-Feed

**Files:** Create `app/app/(tabs)/index.tsx`, `app/components/DealCard.tsx`, `app/lib/format.ts`, `app/lib/__tests__/format.test.ts`

**Interfaces:**
- Produces: `formatEuro(n: number): string` („25,00 €“); `formatAge(iso: string, now: Date): string` („vor 8 Min.“, „vor 3 Std.“, „vor 2 Tagen“); `DealCard` Props `{ deal: DealRow; onPress(): void }`, wobei `DealRow` = `deals` + eingebettetes `listings`.

- [ ] **Step 1: Failing tests**: `formatEuro(25) === "25,00 €"` (mit geschütztem Leerzeichen wie `Intl` es liefert), `formatAge` für 8 Min., 3 Std., 2 Tage.
- [ ] **Step 2:** FAIL → implementieren → PASS (`npx jest lib`).
- [ ] **Step 3:** Feed: Supabase-Query `deals` mit `listings(*)`, `dismissed = false`, sortiert nach `score desc`, 50 Stück. Karte zeigt Bild, Titel, Größe, Plattform, „Kauf X → Verkauf ca. Y“, Marge € und %, Score, Warnungen als Hinweis-Chips, Alter. Filter oben: Mindestmarge (0/10/20/30 €) und Plattform. Pull-to-refresh. Leerer Zustand: „Noch keine Deals. Jarvis sucht alle 10 Minuten.“
- [ ] **Step 4:** Mit echten Daten aus Task 6 prüfen (Browser + Screenshot 390 px).
- [ ] **Step 5:** Commit `feat: deal feed`.

### Task 10: Deal-Detail und „Gekauft“

**Files:** Create `app/app/deal/[id].tsx`

- [ ] **Step 1:** Detailseite: Bildergalerie (alle `image_urls`), Titel, Beschreibung, Rechnung als Tabelle (Kaufpreis, Käufergebühr, Versand Einkauf, Marktwert, Verkaufsgebühr, Versand Verkauf, Marge), „Basierend auf N Vergleichspreisen“, Warnungen.
- [ ] **Step 2:** Knöpfe: „Zur Anzeige“ (öffnet `url` in neuem Tab), „Gekauft“ (legt `purchases` an mit `buy_price = price + shipping`, `target_price = market_value`, Titel/Größe/Zustand/Bild/URL kopiert; danach Wechsel zu `/purchased`), „Ausblenden“ (`dismissed = true`).
- [ ] **Step 3:** Prüfen: Deal öffnen → Gekauft → Eintrag erscheint in Gekauft; Ausblenden → Deal weg aus dem Feed.
- [ ] **Step 4:** Commit `feat: deal detail with purchase and dismiss`.

### Task 11: Gekauft-Liste und Inseratstext

**Files:** Create `app/app/(tabs)/purchased.tsx`, `app/lib/listingText.ts`, `app/lib/__tests__/listingText.test.ts`

**Interfaces:**
- Produces: `buildListingText(p: { title: string; brand: string | null; size: string | null; condition: string | null; measurements?: string | null }): { title: string; body: string }`

Vorlage (exakt):

```
title: "<brand> <title ohne doppelte Marke> Gr. <size>" (max. 80 Zeichen, ohne "Gr." wenn size null)
body:
<title>

Größe: <size>
Zustand: <condition>
Maße: <measurements oder "auf Anfrage">

Privatverkauf, keine Rücknahme. Bei Fragen gerne melden.
```
Zeilen mit `null`-Wert entfallen (außer Maße).

- [ ] **Step 1: Failing tests**: Polo-Beispiel (`brand "Polo Ralph Lauren"`, `title "Polo Ralph Lauren Hoodie Navy"`, `size "L"`, `condition "Gebraucht"`) → Titel `"Polo Ralph Lauren Hoodie Navy Gr. L"` und exakter Body; Titel > 80 Zeichen wird gekürzt; ohne Größe keine „Größe:“-Zeile.
- [ ] **Step 2:** FAIL → implementieren → PASS.
- [ ] **Step 3:** Liste: Bild, Titel, Einkauf, Ziel-Verkauf, erwartete Marge; Knöpfe „Titel kopieren“, „Text kopieren“ (`expo-clipboard`, Bestätigung „Kopiert“), Feld „Maße“ (speichert und aktualisiert den Text), „Verkauft für …“ (setzt `sold_price`, `sold_at`). Oben Summe: investiert, verkauft, Gewinn.
- [ ] **Step 4:** Prüfen im Browser: Text kopieren und in ein Textfeld einfügen → exakt der Vorlagentext.
- [ ] **Step 5:** Commit `feat: purchased list with listing text`.

### Task 12: Einstellungen (Suchaufträge und Schwellen)

**Files:** Create `app/app/(tabs)/settings.tsx`

- [ ] **Step 1:** Suchaufträge: Liste aus `searches`, hinzufügen (Suchbegriff, Max-Preis), aktiv/inaktiv, löschen. Beim ersten Start Vorschläge anbieten (ein Tipp legt sie an): „Polo Ralph Lauren Hoodie“, „Carhartt Jacke“, „Stone Island“, „The North Face Jacke“, „Nike Vintage“.
- [ ] **Step 2:** Schwellen: Mindestmarge €, Mindest-Score, Telegram ab Score (schreibt in `settings`). Gebühren nur anzeigen.
- [ ] **Step 3:** Abmelden-Knopf.
- [ ] **Step 4:** Prüfen: neue Suche anlegen → beim nächsten Scan erscheinen Listings dazu; Telegram-Schwelle auf 50 senken → nächster passender Deal kommt per Telegram.
- [ ] **Step 5:** Commit `feat: settings for searches and thresholds`.

### Abschluss

- [ ] Alle Tests: `deno test supabase/functions/_shared` und `cd app && npx jest` → alles grün.
- [ ] Toni führt durch: Login am Handy, Seite zum Startbildschirm hinzufügen, Telegram-Nachricht bekommen, Deal öffnen, Gekauft drücken, Text kopieren.
