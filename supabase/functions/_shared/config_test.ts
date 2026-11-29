import { assertEquals } from "@std/assert";
import { parse } from "@std/jsonc";

// deno-lint-ignore no-explicit-any
const config = parse(await Deno.readTextFile(new URL("../../config.jsonc", import.meta.url))) as any;

Deno.test("scan and ebay endpoint are deployed without JWT verification", () => {
  assertEquals(config.functions?.scan?.verify_jwt, false);
  assertEquals(config.functions?.["ebay-account-deletion"]?.verify_jwt, false);
  assertEquals(config.functions?.["check-deal"]?.verify_jwt, false);
});

Deno.test("public sign-up is off so only Toni's account exists", () => {
  assertEquals(config.auth?.enable_signup, false);
});
