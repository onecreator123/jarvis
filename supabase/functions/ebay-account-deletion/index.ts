// eBay Marketplace Account Deletion endpoint (required for production keys).
import { getAppToken } from "../_shared/ebay.ts";
import { createHandler } from "./handler.ts";

const env = (k: string) => {
  const v = Deno.env.get(k);
  if (!v) throw new Error(`missing env ${k}`);
  return v;
};

const cache = new Map<string, { pem: string; until: number }>();

async function getPublicKey(kid: string): Promise<string> {
  const hit = cache.get(kid);
  if (hit && hit.until > Date.now()) return hit.pem;
  const token = await getAppToken(env("EBAY_CLIENT_ID"), env("EBAY_CLIENT_SECRET"));
  const res = await fetch(`https://api.ebay.com/commerce/notification/v1/public_key/${encodeURIComponent(kid)}`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!res.ok) throw new Error(`ebay public key ${res.status}`);
  const pem = (await res.json()).key as string;
  cache.set(kid, { pem, until: Date.now() + 3600_000 });
  return pem;
}

Deno.serve(createHandler({
  verificationToken: env("EBAY_VERIFICATION_TOKEN"),
  endpoint: env("EBAY_ENDPOINT_URL"),
  getPublicKey,
}));
