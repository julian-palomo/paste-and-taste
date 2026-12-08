import { createHmac } from "node:crypto";
import { afterEach, describe, expect, it, vi } from "vitest";
import { createApp, noDatabase } from "../src/app.ts";
import type { Alert, AlertSender } from "../src/webhooks/alert-sender.ts";

// The webhook Resend calls about each email's fate, signed through Svix
// (docs/adr/2026-12-08-alerts-on-failed-sign-in-emails.md). Signed here with
// Node's own HMAC, not with the code under test.

// A made-up signing secret: whsec_ and base64, as Resend's are.
const SECRET = `whsec_${Buffer.from("a made-up signing secret, never real").toString("base64")}`;
const ADDRESS = "made-up-person@example.com";
const SUBJECT = "A made-up subject 482913";

afterEach(() => {
  vi.restoreAllMocks();
});

function sign(body: string, { id = "msg_test", secret = SECRET, at = Date.now() } = {}) {
  const timestamp = String(Math.floor(at / 1000));
  const key = Buffer.from(secret.slice("whsec_".length), "base64");
  const signature = createHmac("sha256", key).update(`${id}.${timestamp}.${body}`).digest("base64");
  return { "svix-id": id, "svix-timestamp": timestamp, "svix-signature": `v1,${signature}` };
}

// An event as Resend's pages show it (resend.com/docs/webhooks/emails/bounced
// and /failed, read 8 Dec 2026), with a made-up address and subject.
function event(type: string, extra: Record<string, unknown> = {}) {
  return JSON.stringify({
    type,
    created_at: "2026-12-08T10:15:00.000Z",
    data: {
      email_id: "56761188-7520-42d8-8898-ff6fc54ce618",
      from: "Paste & Taste <login@pasteandtaste.app>",
      to: [ADDRESS],
      subject: SUBJECT,
      tags: { environment: "preview" },
      ...extra,
    },
  });
}

const bounced = () =>
  event("email.bounced", {
    bounce: {
      type: "Permanent",
      subType: "General",
      message: `The address ${ADDRESS} does not exist.`,
      diagnosticCode: [`smtp; 550 5.1.1 <${ADDRESS}>: user unknown`],
    },
  });
const failed = () => event("email.failed", { failed: { reason: "reached_daily_quota" } });

function recordingAlerts() {
  const sent: Alert[] = [];
  const sender: AlertSender = {
    send: async (alert) => {
      sent.push(alert);
    },
  };
  return { sender, sent };
}

function appWith(alertSender: AlertSender, variables: Record<string, string> = {}) {
  return createApp(
    { APP_ENV: "development", RESEND_WEBHOOK_SECRET: SECRET, ...variables },
    noDatabase,
    { alertSender },
  );
}

const post = (app: ReturnType<typeof appWith>, body: string, headers: Record<string, string>) =>
  app.request("/webhooks/resend", {
    method: "POST",
    headers: { "content-type": "application/json", ...headers },
    body,
  });

// Everything the API logged, as text.
function logs() {
  const calls = (["log", "info", "warn", "error"] as const).map((level) =>
    vi.spyOn(console, level).mockImplementation(() => {}),
  );
  return () =>
    calls.flatMap((spy) => spy.mock.calls.map((call) => call.map(String).join(" "))).join("\n");
}

describe("a signed event that needs the owner", () => {
  it.each([
    ["email.bounced", bounced, "Permanent/General"],
    ["email.failed", failed, "reached_daily_quota"],
  ])(
    "%s sends one alert with the event, the reason, the environment and the email's id",
    async (type, body, reason) => {
      const { sender, sent } = recordingAlerts();
      logs();
      const app = appWith(sender);
      const text = body();

      const response = await post(app, text, sign(text));

      expect(response.status).toBe(200);
      expect(await response.json()).toEqual({ received: true });
      expect(sent).toEqual([
        {
          type,
          reason,
          environment: "preview",
          at: "2026-12-08T10:15:00.000Z",
          emailId: "56761188-7520-42d8-8898-ff6fc54ce618",
        },
      ]);
    },
  );

  it.each(["email.delivery_delayed", "email.complained", "email.suppressed"])(
    "%s sends one alert too",
    async (type) => {
      const { sender, sent } = recordingAlerts();
      logs();
      const text = event(type);

      const response = await post(appWith(sender), text, sign(text));

      expect(response.status).toBe(200);
      expect(sent.map((alert) => alert.type)).toEqual([type]);
    },
  );

  // The alert leaves the app's systems: never the address, the subject or the
  // provider's free text.
  it("keeps the address, the subject and the provider's message out of the alert and the log", async () => {
    const { sender, sent } = recordingAlerts();
    const logged = logs();
    const text = bounced();

    await post(appWith(sender), text, sign(text));

    const alert = JSON.stringify(sent);
    for (const secret of [ADDRESS, SUBJECT, "does not exist", "user unknown"]) {
      expect(alert).not.toContain(secret);
      expect(logged()).not.toContain(secret);
    }
    expect(logged()).toContain("email.bounced");
  });

  // A reason is kept only as a short word: anything else could hold an address.
  it("turns a reason that isn't a short word into other", async () => {
    const { sender, sent } = recordingAlerts();
    logs();
    const text = event("email.failed", { failed: { reason: `rejected ${ADDRESS}` } });

    await post(appWith(sender), text, sign(text));

    expect(sent[0]?.reason).toBe("other");
  });

  it("names the environment unknown when the email has no tag for it", async () => {
    const { sender, sent } = recordingAlerts();
    logs();
    const text = event("email.bounced", {
      tags: {},
      bounce: { type: "Permanent", subType: "General" },
    });

    await post(appWith(sender), text, sign(text));

    expect(sent[0]?.environment).toBe("unknown");
  });

  // Resend's retries are the queue: a 5xx makes it try again later.
  it("answers 502 when the alert can't be sent", async () => {
    logs();
    const failing: AlertSender = {
      send: async () => {
        throw new Error("the email binding refused");
      },
    };
    const text = bounced();

    const response = await post(appWith(failing), text, sign(text));

    expect(response.status).toBe(502);
  });
});

describe("an event that doesn't need the owner", () => {
  it("answers 200 and sends nothing", async () => {
    const { sender, sent } = recordingAlerts();
    logs();
    const text = event("email.delivered");

    const response = await post(appWith(sender), text, sign(text));

    expect(response.status).toBe(200);
    expect(sent).toEqual([]);
  });
});

describe("a request that isn't Resend's", () => {
  it.each([
    [
      "a wrong signature",
      (text: string) =>
        sign(text, { secret: `whsec_${Buffer.from("another").toString("base64")}` }),
    ],
    [
      "a missing header",
      (text: string) => {
        const { "svix-signature": _, ...rest } = sign(text);
        return rest;
      },
    ],
    ["an old timestamp", (text: string) => sign(text, { at: Date.now() - 10 * 60 * 1000 })],
  ])("with %s answers 401 and sends nothing", async (_, headers) => {
    const { sender, sent } = recordingAlerts();
    logs();
    const text = bounced();

    const response = await post(appWith(sender), text, headers(text));

    expect(response.status).toBe(401);
    expect(response.headers.get("content-type")).toMatch(/^application\/problem\+json/);
    expect(sent).toEqual([]);
  });

  // The body is signed as it came: one changed byte and the signature fails.
  it("answers 401 when the body was changed after signing", async () => {
    const { sender, sent } = recordingAlerts();
    logs();
    const text = bounced();

    const response = await post(
      appWith(sender),
      text.replace("Permanent", "Transient"),
      sign(text),
    );

    expect(response.status).toBe(401);
    expect(sent).toEqual([]);
  });
});

describe("in development without the signing secret", () => {
  it("answers 503 naming it", async () => {
    const { sender } = recordingAlerts();
    const app = createApp({ APP_ENV: "development" }, noDatabase, { alertSender: sender });
    const text = bounced();

    const response = await post(app, text, sign(text));

    expect(response.status).toBe(503);
    expect(((await response.json()) as { detail: string }).detail).toContain(
      "RESEND_WEBHOOK_SECRET",
    );
  });
});

// Anyone can call the route, so what can be refused without the body is
// refused before it is read: no headers, a timestamp out of tolerance, or a
// declared size far beyond any event's. The answer is the same 401.
describe("a request refused before its body is read", () => {
  // A body that records whether anything pulled from it.
  function watchedBody(text: string) {
    let read = false;
    // highWaterMark 0: a stream pulls as soon as it's made to fill its queue,
    // so with the default it would count as read before anyone read it.
    const stream = new ReadableStream<Uint8Array>(
      {
        pull(controller) {
          read = true;
          controller.enqueue(new TextEncoder().encode(text));
          controller.close();
        },
      },
      { highWaterMark: 0 },
    );
    return { stream, wasRead: () => read };
  }

  const send = (headers: Record<string, string>, body: ReadableStream<Uint8Array>) =>
    appWith(recordingAlerts().sender).request("/webhooks/resend", {
      method: "POST",
      headers: { "content-type": "application/json", ...headers },
      body,
      duplex: "half",
    } as RequestInit);

  it.each([
    ["no svix headers", () => ({})],
    [
      "a timestamp out of tolerance",
      (text: string) => sign(text, { at: Date.now() - 10 * 60 * 1000 }),
    ],
    [
      "a declared size beyond any event's",
      (text: string) => ({ ...sign(text), "content-length": String(1024 * 1024) }),
    ],
  ])("with %s answers 401 without reading the body", async (_, headers) => {
    logs();
    const text = bounced();
    const { stream, wasRead } = watchedBody(text);

    const response = await send(headers(text), stream);

    expect(response.status).toBe(401);
    expect(wasRead()).toBe(false);
  });

  // A body that turns out bigger than declared, or never declared, is still
  // refused once read past the limit.
  it("answers 401 to a body over the limit with no size declared", async () => {
    const { sender, sent } = recordingAlerts();
    logs();
    const text = event("email.bounced", { padding: "x".repeat(70 * 1024) });

    const response = await post(appWith(sender), text, sign(text));

    expect(response.status).toBe(401);
    expect(sent).toEqual([]);
  });
});
