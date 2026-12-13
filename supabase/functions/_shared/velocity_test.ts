import { assertEquals } from "@std/assert";
import { DEFAULT_FAST_RATE, fastRate, MIN_SAMPLES, sellRates, velocityScore } from "./velocity.ts";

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

Deno.test("fastRate is twice the measured average, default without data", () => {
  assertEquals(fastRate([]), DEFAULT_FAST_RATE);
  const samples = Array.from({ length: 100 }, (_, i) => ({ kind: "polo", sold: i < 13 }));
  assertEquals(fastRate(samples), 0.26);
  // An average kind then scores neutral, twice as fast scores full.
  assertEquals(velocityScore(0.13, 0.26), 0.5);
  assertEquals(velocityScore(0.3, 0.26), 1);
});
