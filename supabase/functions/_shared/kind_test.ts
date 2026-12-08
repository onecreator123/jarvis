import { assertEquals } from "@std/assert";
import { itemKind } from "./kind.ts";

const cases: [string, string | null][] = [
  ["Polo Ralph Lauren Hoodie Navy L", "hoodie"],
  ["Polo Ralph Lauren Kapuzenpullover grau", "hoodie"],
  ["Ralph Lauren Poloshirt Custom Fit M", "polo"],
  ["Polo Ralph Lauren Polo Shirt Slim Fit", "polo"],
  ["Lacoste Polo Herren Gr. 5", "polo"],
  ["Polo Ralph Lauren Oxford Hemd Slim Fit", "hemd"],
  ["Stüssy T-Shirt Herren Gr. M Weiß", "tshirt"],
  ["Supreme Box Logo Tee Black", "tshirt"],
  ["Nike Sweatshirt Crewneck Vintage", "pullover"],
  ["Ralph Lauren Strickpullover Zopfmuster", "pullover"],
  ["Stone Island Soft Shell-R Jacket", "jacke"],
  ["The North Face Nuptse Daunenjacke 700", "jacke"],
  ["Carhartt WIP Detroit Jacke", "jacke"],
  ["Arc'teryx Atom Weste", "weste"],
  ["Carhartt Double Knee Pants", "hose"],
  ["Levi's 501 Jeans W32", "hose"],
  ["Nike Air Max 90 Sneaker Gr. 43", "schuhe"],
  ["Supreme Camp Cap Red", "cap"],
  ["Burberry Schal Kaschmir Check", "schal"],
  ["Gucci Gürtel GG Marmont", "guertel"],
  ["Gucci Tasche Umhängetasche", "tasche"],
  ["Nike Shorts Dri-Fit", "shorts"],
  ["adidas Towel Unisex Handtuch 1 x 0,5 m", null],
  ["One Vote Away: How a Single Supreme Court Seat", null],
  ["TOPPS Match Attax Supreme Master Harry Kane", null],
  ["Nike Air Max UK1 EU33 Kinder Schwarz Pink Sneaker", null],
  ["Stone Island Junior, T-shirt, Größe: 142, Schwarz", null],
  ["Polo Ralph Lauren, Sweatshirt, Größe: 92, Blau", null],
  ["Jungen Sportschuhe Adidas (Hoops 3.0 K), Größe 31", null],
  ["adidas AltaVenture Sneaker Baby grau/rosa", null],
  ["Nike Air Max 90 Sneaker EU 43", "schuhe"],
  ["Stüssy Hoodie Größe L", "hoodie"],
];

for (const [title, kind] of cases) {
  Deno.test(`itemKind: ${title}`, () => assertEquals(itemKind(title), kind));
}

Deno.test("shoe model names do not turn clothing into shoes", () => {
  assertEquals(itemKind("Nike Air Max 360 Jacke Herren Large Weiß"), "jacke");
  assertEquals(itemKind("Nike Air Max 90 weiß 43"), "schuhe");
  assertEquals(itemKind("Nike Dunk Low Panda 42"), "schuhe");
});

Deno.test("gloves are not shoes", () => {
  assertEquals(itemKind("Nike Sporthandschuhe Größe L"), null);
  assertEquals(itemKind("Nike Laufschuhe 43"), "schuhe");
});
