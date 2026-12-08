// Checks a webhook that Svix signed, as Resend's are, by hand with Web Crypto
// and no dependency, following https://docs.svix.com/receiving/verifying-payloads/how-manual
// (read 4 Dec 2026):
// - the signed content is `${id}.${timestamp}.${body}`, the raw body as it came;
// - the key is the base64 after the secret's `whsec_` prefix, for HMAC-SHA256;
// - the signature header is a space-delimited list of `v1,<base64>`, and any
//   v1 that matches passes.
// The tolerance: Svix's page says only "within your tolerance"; Standard
// Webhooks, which Svix's libraries wrap, sets 5 minutes either way
// (WEBHOOK_TOLERANCE_IN_SECONDS = 5 * 60), and so does this.

const TOLERANCE_MS = 5 * 60 * 1000;
const PREFIX = "whsec_";

export type SignedRequest = {
  secret: string;
  id: string;
  timestamp: string;
  signature: string;
  body: string;
  // Milliseconds since the epoch: the request's moment is checked against it.
  now: number;
};

// Whether a request's svix-timestamp is within the tolerance: the route asks
// before it reads the body, and the signature asks again.
export function withinTolerance(timestamp: string, now: number): boolean {
  return /^\d+$/.test(timestamp) && Math.abs(now - Number(timestamp) * 1000) <= TOLERANCE_MS;
}

export async function verifySvixSignature(request: SignedRequest): Promise<boolean> {
  const { secret, id, timestamp, signature, body, now } = request;
  if (!withinTolerance(timestamp, now)) return false;
  if (!secret.startsWith(PREFIX)) return false;
  const keyBytes = fromBase64(secret.slice(PREFIX.length));
  if (!keyBytes) return false;

  const key = await crypto.subtle.importKey(
    "raw",
    keyBytes,
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["verify"],
  );
  const content = new TextEncoder().encode(`${id}.${timestamp}.${body}`);
  // subtle.verify compares in constant time, so how long it takes tells
  // nothing about how close a forged signature came.
  for (const entry of signature.split(" ")) {
    const [version, value] = entry.split(",");
    if (version !== "v1" || !value) continue;
    const expected = fromBase64(value);
    if (expected && (await crypto.subtle.verify("HMAC", key, expected, content))) return true;
  }
  return false;
}

// Standard base64 to bytes, or null when it isn't base64.
function fromBase64(text: string): Uint8Array<ArrayBuffer> | null {
  if (!/^[A-Za-z0-9+/]+={0,2}$/.test(text)) return null;
  try {
    return Uint8Array.from(atob(text), (char) => char.charCodeAt(0));
  } catch {
    return null;
  }
}
