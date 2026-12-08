import { createApp, noDatabase } from "@paste-and-taste/api/app";
import { describe, expect, it, vi } from "vitest";
import { recipesShown } from "../src/recipes/recipes-shown.ts";
import { signInShown } from "../src/sign-in/sign-in-shown.ts";

// Every setting the login needs, made up: where it runs outside development,
// the API refuses to start without them.
const LOGIN_SETTINGS = {
  BETTER_AUTH_SECRET: "test-secret-that-is-at-least-32-characters-long",
  RESEND_API_KEY: "test-resend-key",
  PASSKEY_RP_ID: "localhost",
  PASSKEY_ORIGIN: "http://localhost:5173",
  SIGN_UP: "invited",
  RESEND_WEBHOOK_SECRET: "whsec_dGVzdC13ZWJob29rLXNlY3JldA==",
  ALERT_EMAIL_TO: "owner@example.com",
};
// The Worker's send_email binding, which preview's alert on failed sign-in
// emails needs to start; never called here.
const alertEmail = { send: async () => ({}) };

// A route the API didn't mount is its usual 404; a mounted one goes on to the
// database, which noDatabase refuses, so it answers anything but 404.
// The API logs that 500; the test only reads its status.
async function mounted(
  app: ReturnType<typeof createApp>,
  path: string,
  method = "GET",
): Promise<boolean> {
  vi.spyOn(console, "error").mockImplementation(() => {});
  vi.spyOn(console, "warn").mockImplementation(() => {});
  const response = await app.request(path, { method });
  return response.status !== 404;
}

describe("where the login runs", () => {
  it.each(["development", "preview", "production"] as const)(
    "the web app shows the sign-in and the recipes exactly where the API mounts them, in %s",
    async (environment) => {
      const app = createApp({ APP_ENV: environment, ...LOGIN_SETTINGS }, noDatabase, {
        alertEmail,
      });

      expect(await mounted(app, "/login/session")).toBe(signInShown(environment));
      expect(await mounted(app, "/recipes")).toBe(recipesShown(environment));
      // Resend's webhook runs where the sign-in email is sent from: a POST with
      // no signature is its 401 there, and the usual 404 anywhere else.
      expect(await mounted(app, "/webhooks/resend", "POST")).toBe(signInShown(environment));
    },
  );
});
