import { afterEach, describe, expect, it, vi } from "vitest";
import { type Alert, chooseAlertSender } from "../src/webhooks/alert-sender.ts";

// How an alert on a failed sign-in email reaches the owner: an email through
// Cloudflare's send_email binding, or the terminal in development
// (docs/adr/2026-12-08-alerts-on-failed-sign-in-emails.md).

const ALERT: Alert = {
  type: "email.bounced",
  reason: "Permanent/General",
  environment: "preview",
  at: "2026-12-08T10:15:00.000Z",
  emailId: "56761188-7520-42d8-8898-ff6fc54ce618",
};
// Made up: never the owner's real address.
const OWNER = "owner@example.com";

afterEach(() => {
  vi.restoreAllMocks();
});

function recordingBinding() {
  const messages: { to: string; from: string; subject: string; text: string }[] = [];
  return {
    messages,
    binding: {
      send: async (message: (typeof messages)[number]) => {
        messages.push(message);
        return {};
      },
    },
  };
}

describe("chooseAlertSender", () => {
  it("emails the owner through the binding, from the app's alerts address", async () => {
    const { binding, messages } = recordingBinding();

    await chooseAlertSender({ APP_ENV: "preview", ALERT_EMAIL_TO: OWNER }, binding).send(ALERT);

    expect(messages).toHaveLength(1);
    const [message] = messages;
    expect(message?.to).toBe(OWNER);
    expect(message?.from).toBe("Paste & Taste alerts <alerts@pasteandtaste.app>");
    expect(message?.subject).toBe("Paste & Taste: email.bounced in preview");
    for (const value of Object.values(ALERT)) expect(message?.text).toContain(value);
  });

  it("prints the alert in development, with no address or binding", async () => {
    const log = vi.spyOn(console, "log").mockImplementation(() => {});

    await chooseAlertSender({ APP_ENV: "development" }, undefined).send(ALERT);

    expect(log.mock.calls.join("\n")).toContain(ALERT.emailId);
  });

  it.each([
    ["the address", { APP_ENV: "preview" as const }, recordingBinding().binding, /ALERT_EMAIL_TO/],
    [
      "the binding",
      { APP_ENV: "preview" as const, ALERT_EMAIL_TO: OWNER },
      undefined,
      /ALERT_EMAIL binding/,
    ],
  ])("refuses outside development without %s, naming it", (_, config, binding, name) => {
    expect(() => chooseAlertSender(config, binding)).toThrow(name);
  });

  // The binding failing is the route's 502, which makes Resend try again.
  it("lets the binding's failure through, for the route to answer 502", async () => {
    const binding = { send: async () => Promise.reject(new Error("E_RECIPIENT_NOT_ALLOWED")) };

    await expect(
      chooseAlertSender({ APP_ENV: "preview", ALERT_EMAIL_TO: OWNER }, binding).send(ALERT),
    ).rejects.toThrow("E_RECIPIENT_NOT_ALLOWED");
  });
});
