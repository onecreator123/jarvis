import { assertEquals, assertRejects } from "@std/assert";
import { formatDealMessage, sendDealMessage } from "./telegram.ts";
import type { DealResult } from "./types.ts";

const deal = (
  over: Partial<DealResult> = {},
  title = "Polo Ralph Lauren Hoodie L",
  images = ["https://img/1.jpg"],
): DealResult => ({
  listing: {
    platform: "ebay",
    externalId: "1",
    title,
    brand: null,
    size: "L",
    condition: "Gebraucht",
    price: 25,
    shipping: 4.99,
    currency: "EUR",
    url: "https://ebay.de/itm/1",
    imageUrls: images,
    listedAt: null,
    sellerFeedbackCount: 42,
  },
  marketValue: 56,
  marginEur: 21.02,
  marginPct: 0.7,
  score: 67,
  compsCount: 4,
  confidence: 0.27,
  warnings: ["Marktwert unsicher"],
  sellRate: null,
  ...over,
});

const NB = " ";

Deno.test("formatDealMessage shows the sell speed when known", () => {
  const text = formatDealMessage(deal({ sellRate: 0.6, warnings: [] }), "https://j.app", "abc");
  assertEquals(text.split("\n")[3], "🚀 60 % davon sind nach 4 Tagen verkauft");
});

Deno.test("formatDealMessage exact text with warning", () => {
  assertEquals(
    formatDealMessage(deal(), "https://jarvis.netlify.app", "abc"),
    `🔥 <b>Polo Ralph Lauren Hoodie L</b>\n` +
      `Kauf 25,00${NB}€ → Verkauf ca. 56,00${NB}€\n` +
      `Marge 21,02${NB}€ (70 %) · Score 67\n` +
      `⚠️ Marktwert unsicher\n` +
      `<a href="https://ebay.de/itm/1">Zur Anzeige</a> · <a href="https://jarvis.netlify.app/deal/abc">In Jarvis öffnen</a>`,
  );
});

Deno.test("formatDealMessage without warnings has no warning line", () => {
  const t = formatDealMessage(deal({ warnings: [] }), "https://j.app", "abc");
  assertEquals(t.includes("⚠️"), false);
  assertEquals(t.split("\n").length, 4);
});

Deno.test("formatDealMessage escapes html in title", () => {
  const t = formatDealMessage(deal({}, "Hoodie <XL> & mehr"), "https://j.app", "abc");
  assertEquals(t.startsWith("🔥 <b>Hoodie &lt;XL&gt; &amp; mehr</b>"), true);
});

function fakeFetch(body: unknown) {
  const calls: { url: string; body: Record<string, unknown>; signal?: AbortSignal | null }[] = [];
  const fn = (input: string | URL | Request, init?: RequestInit) => {
    calls.push({ url: String(input), body: JSON.parse(String(init?.body)), signal: init?.signal });
    return Promise.resolve(new Response(JSON.stringify(body)));
  };
  return { fn: fn as typeof fetch, calls };
}

Deno.test("sendDealMessage sends photo with caption", async () => {
  const f = fakeFetch({ ok: true });
  await sendDealMessage("T", "42", deal(), "hi", f.fn);
  assertEquals(f.calls[0].url, "https://api.telegram.org/botT/sendPhoto");
  assertEquals(f.calls[0].body, { chat_id: "42", photo: "https://img/1.jpg", caption: "hi", parse_mode: "HTML" });
});

Deno.test("sendDealMessage without image sends text", async () => {
  const f = fakeFetch({ ok: true });
  await sendDealMessage("T", "42", deal({}, "x", []), "hi", f.fn);
  assertEquals(f.calls[0].url, "https://api.telegram.org/botT/sendMessage");
  assertEquals(f.calls[0].body, { chat_id: "42", text: "hi", parse_mode: "HTML" });
});

Deno.test("sendDealMessage throws when telegram says not ok", async () => {
  const f = fakeFetch({ ok: false, description: "Too Many Requests" });
  await assertRejects(() => sendDealMessage("T", "42", deal(), "hi", f.fn), Error, "telegram");
});

Deno.test("telegram request has a timeout signal", async () => {
  const f = fakeFetch({ ok: true });
  await sendDealMessage("T", "42", deal(), "hi", f.fn);
  assertEquals(f.calls[0].signal instanceof AbortSignal, true);
});

Deno.test("sendDealMessage falls back to text when Telegram cannot load the photo", async () => {
  const calls: string[] = [];
  const fn = ((input: string | URL | Request) => {
    calls.push(String(input));
    const ok = String(input).endsWith("sendMessage");
    return Promise.resolve(
      new Response(JSON.stringify(ok ? { ok: true } : { ok: false, description: "Bad Request: failed to get HTTP URL content" }), {
        status: ok ? 200 : 400,
      }),
    );
  }) as typeof fetch;
  await sendDealMessage("T", "42", deal(), "hi", fn);
  assertEquals(calls, ["https://api.telegram.org/botT/sendPhoto", "https://api.telegram.org/botT/sendMessage"]);
});
