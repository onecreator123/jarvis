import { formatAge, formatEuro, formatPct, formatSellRate, htmlToText } from "../format";

const NB = " ";

test("formatEuro uses German format", () => {
  expect(formatEuro(25)).toBe(`25,00${NB}€`);
  expect(formatEuro(1234.5)).toBe(`1.234,50${NB}€`);
});

test("formatPct rounds to whole percent", () => {
  expect(formatPct(0.7009)).toBe("70 %");
});

test("formatAge in minutes, hours and days", () => {
  const now = new Date("2026-11-29T12:10:00Z");
  expect(formatAge("2026-11-29T12:02:00Z", now)).toBe("vor 8 Min.");
  expect(formatAge("2026-11-29T09:10:00Z", now)).toBe("vor 3 Std.");
  expect(formatAge("2026-11-27T12:10:00Z", now)).toBe("vor 2 Tagen");
  expect(formatAge("2026-11-28T11:00:00Z", now)).toBe("vor 1 Tag");
  expect(formatAge("2026-11-29T12:09:50Z", now)).toBe("gerade eben");
});

test("htmlToText strips tags and entities, keeps line breaks", () => {
  expect(htmlToText("<p>Top&nbsp;Zustand</p><br>Größe L &amp; mehr<script>x()</script>")).toBe(
    "Top Zustand\nGröße L & mehr",
  );
  expect(htmlToText(null)).toBe("");
});

test("formatSellRate labels speed and handles unknown", () => {
  expect(formatSellRate(null)).toBe("Verkaufstempo: wird noch gemessen");
  expect(formatSellRate(0.6)).toBe("Verkauft sich schnell: 60 % sind nach 4 Tagen weg");
  expect(formatSellRate(0.3)).toBe("Verkauft sich normal: 30 % sind nach 4 Tagen weg");
  expect(formatSellRate(0.1)).toBe("Verkauft sich langsam: 10 % sind nach 4 Tagen weg");
});
