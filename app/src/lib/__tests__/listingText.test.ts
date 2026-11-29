import { buildListingText } from "../listingText";

test("polo example builds title and body", () => {
  const r = buildListingText({
    title: "Polo Ralph Lauren Hoodie Navy",
    brand: "Polo Ralph Lauren",
    size: "L",
    condition: "Gebraucht",
  });
  expect(r.title).toBe("Polo Ralph Lauren Hoodie Navy Gr. L");
  expect(r.body).toBe(
    "Polo Ralph Lauren Hoodie Navy\n\nGröße: L\nZustand: Gebraucht\nMaße: auf Anfrage\n\n" +
      "Privatverkauf, keine Rücknahme. Bei Fragen gerne melden.",
  );
});

test("brand is prefixed when missing from title", () => {
  expect(buildListingText({ title: "Hoodie Navy", brand: "Carhartt", size: null, condition: null }).title).toBe(
    "Carhartt Hoodie Navy",
  );
});

test("eBay size suffix in title is not doubled", () => {
  expect(buildListingText({ title: "Polo Ralph Lauren Hoodie Gr. L", brand: null, size: "L", condition: null }).title)
    .toBe("Polo Ralph Lauren Hoodie Gr. L");
});

test("title is cut to 80 characters", () => {
  const r = buildListingText({ title: "A".repeat(100), brand: null, size: "M", condition: null });
  expect(r.title.length).toBe(80);
  expect(r.title.endsWith("Gr. M")).toBe(true);
});

test("lines without value are left out, measurements shown", () => {
  const r = buildListingText({ title: "Jacke", brand: null, size: null, condition: null, measurements: "Achsel 58 cm" });
  expect(r.body).toBe("Jacke\n\nMaße: Achsel 58 cm\n\nPrivatverkauf, keine Rücknahme. Bei Fragen gerne melden.");
});
