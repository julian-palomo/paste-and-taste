import { afterAll, beforeAll, expect, it, vi } from "vitest";
import { unstable_readConfig } from "wrangler";
import { signUpByInvitation } from "../src/sign-in/sign-up.ts";

// The API's own config: production's SIGN_UP decides who gets a code. It reads
// the file only, never apps/api/.env.
const API_CONFIG = new URL("../../api/wrangler.jsonc", import.meta.url).pathname;

// Wrangler warns that vars aren't inherited, which is on purpose there.
beforeAll(() => {
  vi.spyOn(console, "warn").mockImplementation(() => {});
});

afterAll(() => {
  vi.restoreAllMocks();
});

// A missing SIGN_UP is "invited" to the API too (apps/api/src/app.ts).
it("says sign-up is by invitation exactly while production's API is invited only", () => {
  const { vars } = unstable_readConfig({ config: API_CONFIG, env: "production" });
  const signUp = (vars as { SIGN_UP?: string }).SIGN_UP ?? "invited";

  expect(signUpByInvitation).toBe(signUp === "invited");
});
