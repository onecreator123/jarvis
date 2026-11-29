import { safeNext } from "../navigation";

test("safeNext keeps in-app paths", () => {
  expect(safeNext("/deal/abc")).toBe("/deal/abc");
});

test("safeNext falls back to the deal list for missing or foreign targets", () => {
  expect(safeNext(undefined)).toBe("/");
  expect(safeNext("https://evil.example")).toBe("/");
  expect(safeNext("//evil.example")).toBe("/");
  expect(safeNext(["/deal/1", "/x"])).toBe("/deal/1");
});
