import { createVerify } from "node:crypto";

export async function challengeResponse(challengeCode: string, verificationToken: string, endpoint: string) {
  // Order is mandatory: challengeCode + verificationToken + endpoint
  const b = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(challengeCode + verificationToken + endpoint),
  );
  return [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, "0")).join("");
}

/** eBay returns the public key PEM on one line; node needs 64-char lines. */
export function formatPem(raw: string): string {
  const m = raw.match(/-----BEGIN PUBLIC KEY-----(.*)-----END PUBLIC KEY-----/s);
  if (!m) return raw;
  const b64 = m[1].replace(/\s+/g, "");
  return `-----BEGIN PUBLIC KEY-----\n${b64.match(/.{1,64}/g)!.join("\n")}\n-----END PUBLIC KEY-----\n`;
}

export async function verifySignature(
  rawBody: string,
  signatureHeader: string | null,
  getPublicKey: (kid: string) => Promise<string>,
): Promise<boolean> {
  if (!signatureHeader) return false;
  try {
    const sig = JSON.parse(atob(signatureHeader));
    if (!sig.kid || !sig.signature) return false;
    const pem = formatPem(await getPublicKey(sig.kid));
    const v = createVerify("sha1"); // eBay signs ECDSA over SHA-1
    v.update(rawBody);
    v.end();
    return v.verify(pem, sig.signature, "base64");
  } catch {
    return false;
  }
}

export function createHandler(deps: {
  verificationToken: string;
  endpoint: string;
  getPublicKey: (kid: string) => Promise<string>;
}) {
  return async (req: Request): Promise<Response> => {
    if (req.method === "GET") {
      const code = new URL(req.url).searchParams.get("challenge_code");
      if (!code) return new Response("missing challenge_code", { status: 400 });
      return Response.json({ challengeResponse: await challengeResponse(code, deps.verificationToken, deps.endpoint) });
    }
    if (req.method === "POST") {
      const body = await req.text();
      if (!(await verifySignature(body, req.headers.get("x-ebay-signature"), deps.getPublicKey))) {
        return new Response("invalid signature", { status: 412 });
      }
      // Jarvis stores no eBay user data, so there is nothing to delete.
      return new Response(null, { status: 204 });
    }
    return new Response("method not allowed", { status: 405 });
  };
}
