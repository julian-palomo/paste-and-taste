// One GET of a page, gentle and measured. Every request of the spike goes
// through `getPage`, which waits for each pause, the page's and
// `robots.txt`'s alike.

import type { Fetched } from "./types.ts";

/**
 * Sent with every request. It names the app and no person, and deliberately
 * no browser: never impersonate one. The real import may send another, which
 * may change which sites answer.
 */
export const USER_AGENT = "paste-and-taste-web-page-spike/1 (+https://pasteandtaste.app)";

export const PAUSE_ANY_MS = 5_000;
export const PAUSE_SAME_HOST_MS = 30_000;
const MAX_REDIRECTS = 5;
const MAX_BYTES = 5 * 1024 * 1024;
const MAX_MS = 20_000;

let lastAt = 0;
const lastAtByHost = new Map<string, number>();

const sleep = (ms: number) => new Promise((done) => setTimeout(done, ms));

/** Waits until 5 s have passed since any request, and 30 s since one to the same host. */
async function pace(host: string): Promise<void> {
  const now = Date.now();
  const due = Math.max(lastAt + PAUSE_ANY_MS, (lastAtByHost.get(host) ?? 0) + PAUSE_SAME_HOST_MS);
  if (due > now) await sleep(due - now);
  lastAt = Date.now();
  lastAtByHost.set(host, lastAt);
}

/**
 * One request. No cookie is ever sent: the headers name none, and nothing
 * keeps a `Set-Cookie` that comes back.
 */
function get(url: URL, signal: AbortSignal): Promise<Response> {
  return fetch(url, {
    redirect: "manual",
    signal,
    headers: {
      "user-agent": USER_AGENT,
      accept: "text/html,application/xhtml+xml;q=0.9,*/*;q=0.5",
    },
  });
}

type Read = { bytes: Uint8Array; capped: "size" | null };

/** The body, up to the size cap: the rest is never downloaded. */
async function readCapped(response: Response, maxBytes: number): Promise<Read> {
  const reader = response.body?.getReader();
  if (!reader) return { bytes: new Uint8Array(), capped: null };
  const chunks: Uint8Array[] = [];
  let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    chunks.push(value);
    total += value.byteLength;
    if (total >= maxBytes) {
      await reader.cancel();
      return { bytes: joined(chunks, maxBytes), capped: "size" };
    }
  }
  return { bytes: joined(chunks, total), capped: null };
}

function joined(chunks: Uint8Array[], length: number): Uint8Array {
  const out = new Uint8Array(length);
  let at = 0;
  for (const chunk of chunks) {
    const part = chunk.subarray(0, Math.min(chunk.byteLength, length - at));
    out.set(part, at);
    at += part.byteLength;
    if (at >= length) break;
  }
  return out;
}

/** The charset from the header, else from a `<meta>` in the first 2 KB, else UTF-8. */
function decode(bytes: Uint8Array, contentType: string | null): string {
  const fromHeader = /charset=["']?([\w-]+)/i.exec(contentType ?? "")?.[1];
  const head = new TextDecoder("latin1").decode(bytes.subarray(0, 2048));
  const fromMeta = /<meta[^>]+charset=["']?([\w-]+)/i.exec(head)?.[1];
  try {
    return new TextDecoder(fromHeader ?? fromMeta ?? "utf-8").decode(bytes);
  } catch {
    return new TextDecoder("utf-8").decode(bytes);
  }
}

export type Got = { fetched: Fetched; text: string | null; finalUrl: URL };

/**
 * Follows redirects by hand, each `Location` checked again (http or https
 * only), up to 5. Each hop waits for its pause first, outside the clock: the
 * time cap and the recorded time count the hops and the body, never the
 * pauses, or a pause before a busy host would use up the cap.
 */
export async function getPage(address: string, maxBytes = MAX_BYTES): Promise<Got> {
  const first = new URL(address);
  let current = first;
  let redirects = 0;
  let spentMs = 0;
  let hopStarted = 0;
  const elapsed = () => spentMs + (hopStarted === 0 ? 0 : Date.now() - hopStarted);
  const fetched = (patch: Partial<Fetched>): Fetched => ({
    status: null,
    contentType: null,
    bytes: 0,
    ms: elapsed(),
    redirects,
    crossHost: current.host !== first.host,
    capped: null,
    refused: null,
    setsCookie: false,
    error: null,
    ...patch,
  });
  try {
    for (;;) {
      await pace(current.host);
      hopStarted = Date.now();
      const signal = AbortSignal.timeout(Math.max(1, MAX_MS - spentMs));
      const response = await get(current, signal);
      const location = response.headers.get("location");
      if (response.status >= 300 && response.status < 400 && location) {
        await response.body?.cancel();
        spentMs = elapsed();
        hopStarted = 0;
        if (redirects === MAX_REDIRECTS) {
          return {
            fetched: fetched({ status: response.status, error: "too many redirects" }),
            text: null,
            finalUrl: current,
          };
        }
        const next = new URL(location, current);
        if (next.protocol !== "https:" && next.protocol !== "http:") {
          return {
            fetched: fetched({ status: response.status, error: "redirect to another scheme" }),
            text: null,
            finalUrl: current,
          };
        }
        current = next;
        redirects++;
        continue;
      }
      const contentType = response.headers.get("content-type");
      const { bytes, capped } = await readCapped(response, maxBytes);
      const refused =
        response.headers.get("cf-mitigated") === "challenge"
          ? "challenge"
          : [401, 402, 403, 429].includes(response.status)
            ? "status"
            : null;
      return {
        fetched: fetched({
          status: response.status,
          contentType,
          bytes: bytes.byteLength,
          capped,
          refused,
          setsCookie: response.headers.has("set-cookie"),
        }),
        text: decode(bytes, contentType),
        finalUrl: current,
      };
    }
  } catch (error) {
    const timedOut = error instanceof DOMException && error.name === "TimeoutError";
    return {
      fetched: fetched({
        capped: timedOut ? "time" : null,
        error: timedOut ? "time cap" : "network error",
      }),
      text: null,
      finalUrl: current,
    };
  }
}
