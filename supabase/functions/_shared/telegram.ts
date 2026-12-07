import type { DealResult } from "./types.ts";
import { SELL_WINDOW_DAYS } from "./velocity.ts";

const euro = new Intl.NumberFormat("de-DE", { style: "currency", currency: "EUR" });
const esc = (s: string) =>
  s.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll('"', "&quot;");

export function formatDealMessage(d: DealResult, appUrl: string, dealId: string): string {
  const lines = [
    `🔥 <b>${esc(d.listing.title)}</b>`,
    `Kauf ${euro.format(d.listing.price)} → Verkauf ca. ${euro.format(d.marketValue)}`,
    `Marge ${euro.format(d.marginEur)} (${Math.round(d.marginPct * 100)} %) · Score ${d.score}`,
  ];
  if (d.sellRate !== null) {
    lines.push(`🚀 ${Math.round(d.sellRate * 100)} % davon sind nach ${SELL_WINDOW_DAYS} Tagen verkauft`);
  }
  if (d.warnings.length) lines.push(`⚠️ ${d.warnings.join(", ")}`);
  lines.push(
    `<a href="${esc(d.listing.url)}">Zur Anzeige</a> · <a href="${
      esc(`${appUrl}/deal/${dealId}`)
    }">In Jarvis öffnen</a>`,
  );
  return lines.join("\n");
}

export async function sendDealMessage(
  botToken: string,
  chatId: string,
  d: DealResult,
  text: string,
  fetchFn: typeof fetch = fetch,
): Promise<void> {
  const photo = d.listing.imageUrls[0];
  const [method, body] = photo
    ? ["sendPhoto", { chat_id: chatId, photo, caption: text, parse_mode: "HTML" }]
    : ["sendMessage", { chat_id: chatId, text, parse_mode: "HTML" }];
  const res = await fetchFn(`https://api.telegram.org/bot${botToken}/${method}`, {
    method: "POST",
    signal: AbortSignal.timeout(10_000),
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const data = await res.json().catch(() => ({ ok: false }));
  if (!data.ok) throw new Error(`telegram ${res.status}: ${data.description ?? "unknown error"}`);
}
