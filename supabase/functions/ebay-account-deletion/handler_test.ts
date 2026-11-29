import { assertEquals } from "@std/assert";
import { createSign, generateKeyPairSync } from "node:crypto";
import { challengeResponse, createHandler, formatPem, verifySignature } from "./handler.ts";

const ENDPOINT = "https://x.supabase.co/functions/v1/ebay-account-deletion";
const TOKEN = "t".repeat(32);

async function sha256hex(s: string) {
  const b = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s));
  return [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, "0")).join("");
}

const { publicKey, privateKey } = generateKeyPairSync("ec", { namedCurve: "prime256v1" });
const pem = publicKey.export({ type: "spki", format: "pem" }).toString();
const body = JSON.stringify({
  metadata: { topic: "MARKETPLACE_ACCOUNT_DELETION" },
  notification: { notificationId: "n1" },
});
const header = (b: string, kid = "k1") => {
  const s = createSign("sha1");
  s.update(b);
  const signature = s.sign(privateKey, "base64");
  return btoa(JSON.stringify({ alg: "ECDSA", kid, signature, digest: "SHA1" }));
};
const keys = (kid: string) => Promise.resolve(kid === "k1" ? pem : Promise.reject(new Error("unknown kid")));

Deno.test("challengeResponse hashes code + token + endpoint", async () => {
  assertEquals(await challengeResponse("abc", TOKEN, ENDPOINT), await sha256hex("abc" + TOKEN + ENDPOINT));
});

Deno.test("formatPem adds line breaks to eBay's one-line key", () => {
  const raw = pem.replaceAll("\n", "");
  assertEquals(formatPem(raw).trim(), pem.trim());
});

Deno.test("valid signature verifies", async () => {
  assertEquals(await verifySignature(body, header(body), keys), true);
});

Deno.test("tampered body, bad header or unknown kid fail", async () => {
  assertEquals(await verifySignature(body + " ", header(body), keys), false);
  assertEquals(await verifySignature(body, "not-base64-json", keys), false);
  assertEquals(await verifySignature(body, null, keys), false);
  assertEquals(await verifySignature(body, header(body, "k2"), keys), false);
});

const handler = createHandler({ verificationToken: TOKEN, endpoint: ENDPOINT, getPublicKey: keys });

Deno.test("GET challenge returns 200 with challengeResponse", async () => {
  const res = await handler(new Request(`${ENDPOINT}?challenge_code=abc`));
  assertEquals(res.status, 200);
  assertEquals(await res.json(), { challengeResponse: await sha256hex("abc" + TOKEN + ENDPOINT) });
});

Deno.test("POST with valid signature returns 204, invalid 412", async () => {
  const ok = await handler(
    new Request(ENDPOINT, { method: "POST", body, headers: { "x-ebay-signature": header(body) } }),
  );
  assertEquals(ok.status, 204);
  const bad = await handler(
    new Request(ENDPOINT, { method: "POST", body, headers: { "x-ebay-signature": header("x") } }),
  );
  assertEquals(bad.status, 412);
});
