const FAKE_PATTERN = /(replica|1:1|inspired|fake|nachgemacht|\bstyle\b)/i;

export function detectWarnings(a: {
  title: string;
  price: number;
  marketValue: number;
  compsCount: number;
  sellerFeedbackCount: number | null;
}): string[] {
  const w: string[] = [];
  if (FAKE_PATTERN.test(a.title)) w.push("Mögliche Fälschung");
  if (a.price < 0.3 * a.marketValue) w.push("Preis verdächtig niedrig");
  if (a.compsCount < 5) w.push("Marktwert unsicher");
  if (a.sellerFeedbackCount !== null && a.sellerFeedbackCount < 5) w.push("Neuer Verkäufer");
  return w;
}

const clamp = (x: number) => Math.max(0, Math.min(1, x));

/** Deal score 0–100: margin €, margin %, confidence, velocity, freshness; −15 per warning. */
export function scoreDeal(a: {
  marginEur: number;
  marginPct: number;
  compsCount: number;
  velocity: number;
  ageMinutes: number;
  warnings: string[];
}): { score: number; confidence: number } {
  const confidence = clamp(a.compsCount / 15);
  const fresh = clamp(1 - a.ageMinutes / 1440);
  let s = 100 *
    (0.35 * clamp(a.marginEur / 40) + 0.25 * clamp(a.marginPct) + 0.2 * confidence + 0.1 * clamp(a.velocity) +
      0.1 * fresh);
  s -= 15 * a.warnings.length;
  return { score: Math.round(Math.max(0, Math.min(100, s))), confidence };
}
