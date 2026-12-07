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
];

for (const [title, kind] of cases) {
  Deno.test(`itemKind: ${title}`, () => assertEquals(itemKind(title), kind));
}
