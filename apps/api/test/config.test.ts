import { describe, expect, it } from "vitest";
import { createApp, noDatabase } from "../src/app.ts";

it("refuses to build without APP_ENV, and names it", () => {
  expect(() => createApp({}, noDatabase)).toThrow(/APP_ENV/);
});

// Made up: the tests never use a real secret or key.
const PREVIEW = {
  APP_ENV: "preview",
  BETTER_AUTH_SECRET: "test-secret-that-is-at-least-32-characters-long",
  RESEND_API_KEY: "test-resend-key",
  RESEND_WEBHOOK_SECRET: "whsec_dGVzdC13ZWJob29rLXNlY3JldA==",
  ALERT_EMAIL_TO: "owner@example.com",
  PASSKEY_RP_ID: "preview.pasteandtaste.app",
  PASSKEY_ORIGIN: "https://preview.pasteandtaste.app",
  SIGN_UP: "invited",
};

function without(...names: string[]) {
  return Object.fromEntries(Object.entries(PREVIEW).filter(([name]) => !names.includes(name)));
}

// The Worker's send_email binding, as createApp takes it from src/worker.ts.
const alertEmail = { send: async () => ({}) };

describe("where the login runs outside development", () => {
  it("starts with every setting", () => {
    expect(() => createApp(PREVIEW, noDatabase, { alertEmail })).not.toThrow();
  });

  it.each([
    "BETTER_AUTH_SECRET",
    "RESEND_API_KEY",
    "PASSKEY_RP_ID",
    "PASSKEY_ORIGIN",
    "RESEND_WEBHOOK_SECRET",
    "ALERT_EMAIL_TO",
  ])("refuses to start without %s, naming it", (name) => {
    expect(() => createApp(without(name), noDatabase, { alertEmail })).toThrow(name);
  });

  // An alert with nowhere to go would be dropped: the API won't start.
  it("refuses to start without the ALERT_EMAIL binding, naming it", () => {
    expect(() => createApp(PREVIEW, noDatabase)).toThrow(/ALERT_EMAIL binding/);
  });

  it("names every setting missing, not only the first", () => {
    const start = () => createApp(without("BETTER_AUTH_SECRET", "RESEND_API_KEY"), noDatabase);

    expect(start).toThrow(/BETTER_AUTH_SECRET.*RESEND_API_KEY/);
  });

  it("starts in production with none of them, where the login doesn't run", () => {
    const production = { APP_ENV: "production", SIGN_UP: "invited" };

    expect(() => createApp(production, noDatabase)).not.toThrow();
  });
});
