import { assertEquals } from "@std/assert";
import { MIN_SAMPLES, sellRates, velocityScore } from "./velocity.ts";

Deno.test("sellRates per kind, only with enough samples", () => {
  const samples = [
    ...[true, true, true, false, false].map((sold) => ({ kind: "polo", sold })),
    ...[true, false].map((sold) => ({ kind: "jacke", sold })),
    { kind: null, sold: true },
  ];
  assertEquals(MIN_SAMPLES, 5);
  assertEquals(sellRates(samples), new Map([["polo", 0.6]]));
});

Deno.test("velocityScore: unknown neutral, fast capped at 1", () => {
  assertEquals(velocityScore(null), 0.5);
  assertEquals(velocityScore(0), 0);
  assertEquals(velocityScore(0.25), 0.5);
  assertEquals(velocityScore(0.8), 1);
});
