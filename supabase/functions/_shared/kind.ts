/**
 * The kind of garment a title describes, so a T-shirt is compared with T-shirts and not with jackets
 * of the same brand. Order matters: the first match wins. null means "not clothing Jarvis knows".
 */
const KINDS: [string, RegExp][] = [
  ["schuhe", /(?<!hand)schuh|sneaker|trainers?\b|boots?\b|stiefel|sandale|slides?\b|loafer/],
  ["tasche", /tasche|\bbag\b|rucksack|backpack|beutel|geldb(ö|oe)rse|portemonnaie|wallet/],
  ["cap", /\bcap\b|\bkappe|m(ü|ue)tze|beanie|bucket hat|\bhat\b/],
  ["schal", /schal\b|\bscarf/],
  ["guertel", /g(ü|ue)rtel|\bbelt\b/],
  ["hoodie", /hoodie|hoody|kapuze|kapuzen|zip.?hood/],
  ["weste", /weste\b|\bvest\b|gilet|bodywarmer/],
  ["jacke", /jacke|jacket|parka|mantel|\bcoat\b|windbreaker|anorak|blouson|overshirt|steppjacke|puffer/],
  ["shorts", /shorts|bermuda/],
  ["hose", /hose\b|jeans|\bpants\b|trousers|chino|jogger|cargo/],
  ["kleid", /kleid|\bdress\b|\brock\b|skirt/],
  ["hemd", /hemd|oxford|button.?down|flanell|\bshirt\b(?=.*(langarm|long sleeve))/],
  ["pullover", /pullover|pulli|sweatshirt|sweater|crewneck|strick|\bknit|jumper|fleece|quarter.?zip|troyer/],
  ["polo", /poloshirt|polo.?shirt|polohemd|\bpolo\b(?!\s+(ralph|by ralph|rl\b|jeans|sport))/],
  ["tshirt", /t-?shirt|\btee\b|longsleeve|\bshirt\b/],
  // Shoe model names last: "Nike Air Max Jacke" is a jacket.
  ["schuhe", /air max|air force|\bdunk\b|jordan \d/],
];

/** Kids' clothing sells for far less than adult sizes of the same brand, so it is left out entirely. */
const KIDS = /kinder|\bkids?\b|junior|jungen|m(ä|ae)dchen|\bbaby|toddler|\bgr(ö|oe)(ß|ss)e:?\s*(5[06]|6[28]|7[4-9]|8[06]|9[28]|1[0-6][0-9])\b|\bgr\.?\s*(9[28]|1[0-6][0-9])\b|\beu\s*(1[6-9]|2[0-9]|3[0-4])\b/;

export function itemKind(title: string): string | null {
  const t = title.toLowerCase();
  if (KIDS.test(t)) return null;
  for (const [kind, re] of KINDS) if (re.test(t)) return kind;
  return null;
}
