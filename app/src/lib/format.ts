const euro = new Intl.NumberFormat("de-DE", { style: "currency", currency: "EUR" });

export const formatEuro = (n: number): string => euro.format(n);

export const formatPct = (x: number): string => `${Math.round(x * 100)} %`;

export function formatAge(iso: string, now: Date = new Date()): string {
  const min = Math.floor((now.getTime() - Date.parse(iso)) / 60000);
  if (min < 1) return "gerade eben";
  if (min < 60) return `vor ${min} Min.`;
  const h = Math.floor(min / 60);
  if (h < 24) return `vor ${h} Std.`;
  const d = Math.floor(h / 24);
  return d === 1 ? "vor 1 Tag" : `vor ${d} Tagen`;
}

/** How fast this kind of garment sells, for deal pages; null while Jarvis is still measuring. */
export function formatSellRate(rate: number | null): string {
  if (rate === null) return "Verkaufstempo: wird noch gemessen";
  const label = rate >= 0.5 ? "Verkauft sich schnell" : rate >= 0.25 ? "Verkauft sich normal" : "Verkauft sich langsam";
  return `${label}: ${formatPct(rate)} sind nach 4 Tagen weg`;
}

/** eBay descriptions are HTML; show them as plain text. */
export function htmlToText(html: string | null): string {
  if (!html) return "";
  return html
    .replace(/<(script|style)[\s\S]*?<\/\1>/gi, "")
    .replace(/<br\s*\/?>|<\/(p|div|li|h\d)>/gi, "\n")
    .replace(/<[^>]+>/g, "")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/[ \t]+/g, " ")
    .replace(/\n\s*\n+/g, "\n")
    .trim();
}
