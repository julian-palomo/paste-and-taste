import { describe, expect, it } from "vitest";
import {
  clearPasskeyMarkCookie,
  PASSKEY_MARK_MAX_AGE_S,
  passkeyMarkCookie,
  readPasskeyMark,
} from "../src/sign-in/passkey-mark.ts";

// The mark says only that a passkey was used in this browser: no address,
// no id. The web app's server sets and reads it; the API never sees it.
describe("the passkey mark", () => {
  it("is HttpOnly, SameSite=Lax, for the whole site, for a year", () => {
    expect(passkeyMarkCookie({ secure: false }).split("; ")).toEqual([
      "passkey_used=1",
      "Path=/",
      "HttpOnly",
      "SameSite=Lax",
      "Max-Age=31536000",
    ]);
    expect(PASSKEY_MARK_MAX_AGE_S).toBe(365 * 24 * 60 * 60);
  });

  it.each([
    [true, true],
    [false, false],
  ])("is Secure only over HTTPS: secure %s", (secure, has) => {
    expect(passkeyMarkCookie({ secure }).split("; ").includes("Secure")).toBe(has);
    expect(clearPasskeyMarkCookie({ secure }).split("; ").includes("Secure")).toBe(has);
  });

  it("is deleted by an expired cookie of the same name and path", () => {
    expect(clearPasskeyMarkCookie({ secure: false }).split("; ")).toEqual([
      "passkey_used=",
      "Path=/",
      "HttpOnly",
      "SameSite=Lax",
      "Max-Age=0",
    ]);
  });

  it("reads back among other cookies, and nothing else counts", () => {
    expect(readPasskeyMark("better-auth.session_token=a; passkey_used=1; theme=dark")).toBe(true);
    expect(readPasskeyMark("passkey_used=0")).toBe(false);
    expect(readPasskeyMark("other_passkey_used=1")).toBe(false);
    expect(readPasskeyMark(undefined)).toBe(false);
  });
});
