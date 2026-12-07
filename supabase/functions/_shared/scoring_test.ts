import { assertEquals } from "@std/assert";
import { detectWarnings, scoreDeal } from "./scoring.ts";

Deno.test("score polo example", () => {
  assertEquals(
    scoreDeal({ marginEur: 21.02, marginPct: 0.7, compsCount: 12, velocity: 0.5, ageMinutes: 10, warnings: [] }),
    { score: 67, confidence: 0.8 },
  );
});

Deno.test("fast seller with 10 € margin beats slow seller with 40 € margin", () => {
  const base = { compsCount: 15, ageMinutes: 10, warnings: [] };
  const fast = scoreDeal({ ...base, marginEur: 10, marginPct: 0.4, velocity: 1 }).score;
  const slow = scoreDeal({ ...base, marginEur: 40, marginPct: 1, velocity: 0.1 }).score;
  assertEquals(fast > slow, true);
});

Deno.test("warnings lower score and clamp at 0", () => {
  assertEquals(
    scoreDeal({ marginEur: 5, marginPct: 0.1, compsCount: 2, velocity: 0, ageMinutes: 2000, warnings: ["a", "b", "c"] })
      .score,
    0,
  );
});

Deno.test("detectWarnings fake keyword and few comps", () => {
  assertEquals(
    detectWarnings({
      title: "Ralph Lauren Hoodie 1:1",
      price: 25,
      marketValue: 56,
      compsCount: 3,
      sellerFeedbackCount: 100,
    }),
    ["Mögliche Fälschung", "Marktwert unsicher"],
  );
});

Deno.test("detectWarnings suspicious price and new seller", () => {
  assertEquals(
    detectWarnings({
      title: "Stone Island Jacke",
      price: 10,
      marketValue: 120,
      compsCount: 10,
      sellerFeedbackCount: 0,
    }),
    ["Preis verdächtig niedrig", "Neuer Verkäufer"],
  );
});

Deno.test("detectWarnings clean listing has none", () => {
  assertEquals(
    detectWarnings({
      title: "Polo Ralph Lauren Hoodie",
      price: 25,
      marketValue: 56,
      compsCount: 12,
      sellerFeedbackCount: null,
    }),
    [],
  );
});
