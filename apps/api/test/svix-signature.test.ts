import { describe, expect, it } from "vitest";
import { verifySvixSignature } from "../src/webhooks/svix-signature.ts";

// Svix's own worked example, from https://docs.svix.com/receiving/verifying-payloads/how-manual
// (read 4 Dec 2026), so the check is tested against Svix's numbers and not
// only against itself.
const EXAMPLE = {
  secret: "whsec_plJ3nmyCDGBKInavdOK15jsl",
  id: "msg_loFOjxBNrRLzqYUf",
  timestamp: "1731705121",
  body: '{"event_type":"ping","data":{"success":true}}',
  signature: "v1,rAvfW3dJ/X/qxhsaXPOyyCGmRKsaKWcsNccKXlIktD0=",
};
// The example's own moment, in milliseconds.
const AT = Number(EXAMPLE.timestamp) * 1000;
const check = (overrides: Partial<typeof EXAMPLE> = {}, now = AT) =>
  verifySvixSignature({ ...EXAMPLE, ...overrides, now });

describe("verifySvixSignature", () => {
  it("passes Svix's own example", async () => {
    expect(await check()).toBe(true);
  });

  it("fails when a byte of the body changes", async () => {
    expect(await check({ body: EXAMPLE.body.replace("true", "fals") })).toBe(false);
  });

  it("fails when the id or the timestamp signed differs", async () => {
    expect(await check({ id: "msg_other" })).toBe(false);
    expect(await check({ timestamp: "1731705122" }, AT + 1000)).toBe(false);
  });

  it("fails with no v1 signature, or another version only", async () => {
    expect(await check({ signature: "" })).toBe(false);
    expect(await check({ signature: "v2,rAvfW3dJ/X/qxhsaXPOyyCGmRKsaKWcsNccKXlIktD0=" })).toBe(
      false,
    );
  });

  // The header is a space-delimited list: any v1 that matches passes.
  it("passes when the right signature is the second of several", async () => {
    expect(await check({ signature: `v1,bm90IGl0 ${EXAMPLE.signature}` })).toBe(true);
  });

  it("fails with a secret that isn't Svix's whsec_ base64", async () => {
    expect(await check({ secret: "plJ3nmyCDGBKInavdOK15jsl" })).toBe(false);
    expect(await check({ secret: "whsec_not base64!" })).toBe(false);
  });

  // Standard Webhooks, which Svix's libraries wrap, allows 5 minutes either way.
  it.each([
    ["300 seconds late", AT + 300_000, true],
    ["301 seconds late", AT + 301_000, false],
    ["300 seconds early", AT - 300_000, true],
    ["301 seconds early", AT - 301_000, false],
  ])("with the clock %s, is %s", async (_, now, valid) => {
    expect(await check({}, now)).toBe(valid);
  });

  it("fails with a timestamp that isn't a number", async () => {
    expect(await check({ timestamp: "soon" })).toBe(false);
  });
});
