import { assertEquals } from "@std/assert";
import { computeMargin, robustMedian } from "./pricing.ts";

Deno.test("robustMedian removes outliers", () => {
  assertEquals(robustMedian([40, 50, 55, 56, 57, 60, 200]), { median: 55.5, n: 6 });
});

Deno.test("robustMedian ignores non-positive and empty", () => {
  assertEquals(robustMedian([0, -5]), { median: null, n: 0 });
  assertEquals(robustMedian([30]), { median: 30, n: 1 });
});

Deno.test("computeMargin polo example", () => {
  const fees = { buyerFee: 0, buyerFeePct: 0, sellFeePct: 0, shippingSell: 4.99 };
  assertEquals(computeMargin({ buyPrice: 25, shippingBuy: 4.99, marketValue: 56, fees }), {
    marginEur: 21.02,
    marginPct: 0.7,
  });
});

Deno.test("computeMargin with vinted buyer fee", () => {
  const fees = { buyerFee: 0.70, buyerFeePct: 0.05, sellFeePct: 0, shippingSell: 4.99 };
  assertEquals(computeMargin({ buyPrice: 25, shippingBuy: 4.99, marketValue: 56, fees }), {
    marginEur: 19.07,
    marginPct: 0.6,
  });
});

Deno.test("computeMargin negative when price above market", () => {
  const fees = { buyerFee: 0, buyerFeePct: 0, sellFeePct: 0, shippingSell: 4.99 };
  const r = computeMargin({ buyPrice: 70, shippingBuy: 4.99, marketValue: 56, fees });
  assertEquals(r.marginEur < 0, true);
});
