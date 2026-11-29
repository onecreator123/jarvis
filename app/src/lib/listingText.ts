export interface ListingInput {
  title: string;
  brand: string | null;
  size: string | null;
  condition: string | null;
  measurements?: string | null;
}

const MAX_TITLE = 80;
const FOOTER = "Privatverkauf, keine Rücknahme. Bei Fragen gerne melden.";

/** Ready-to-paste title and description for Toni's own listing (fixed template, no AI). */
export function buildListingText(p: ListingInput): { title: string; body: string } {
  let base = p.title.trim();
  if (p.brand && !base.toLowerCase().includes(p.brand.toLowerCase())) base = `${p.brand} ${base}`;
  const hasSize = p.size !== null && new RegExp(`\\b${p.size}\\b`).test(base);
  const suffix = p.size && !hasSize ? ` Gr. ${p.size}` : "";
  const title = base.slice(0, MAX_TITLE - suffix.length).trimEnd() + suffix;

  const details = [
    p.size ? `Größe: ${p.size}` : null,
    p.condition ? `Zustand: ${p.condition}` : null,
    `Maße: ${p.measurements?.trim() || "auf Anfrage"}`,
  ].filter(Boolean);
  return { title, body: `${p.title.trim()}\n\n${details.join("\n")}\n\n${FOOTER}` };
}
