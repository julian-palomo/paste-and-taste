import { createRoute, OpenAPIHono, z } from "@hono/zod-openapi";
import { AppError } from "../errors/app-error.ts";
import { loggableError } from "../errors/loggable-error.ts";
import { ProblemDetails, problemResponses } from "../errors/problem-details.ts";
import { AlertNotSentError, type AlertSender } from "./alert-sender.ts";
import { eventReason, eventType, toAlert } from "./resend-event.ts";
import { verifySvixSignature, withinTolerance } from "./svix-signature.ts";

// Webhooks other services call. Only Resend's so far: it tells the API what
// became of each email it sent (docs/adr/2026-12-08-alerts-on-failed-sign-in-emails.md).

type WebhooksDeps = {
  // Resend's signing secret; without it (development only) the route
  // answers 503 naming it.
  secret: string | undefined;
  alertSender: AlertSender;
  now?: () => number;
};

// Far beyond any of Resend's events, which are a few KB.
const MAX_BODY_BYTES = 64 * 1024;

const WebhookReceived = z.object({ received: z.literal(true) }).openapi("WebhookReceived");

function problem(description: string) {
  return { description, content: { "application/problem+json": { schema: ProblemDetails } } };
}

// The body is documented, not validated: the signature is checked over the
// raw bytes before anything parses them, and a zod body would parse first.
const resendEvent = createRoute({
  method: "post",
  path: "/resend",
  description:
    "Resend's webhook: an email event signed through Svix (svix-id, svix-timestamp and svix-signature over the raw body). Only Resend calls it.",
  responses: {
    200: {
      description: "The event was received, and its alert, if it needs one, handed over.",
      content: { "application/json": { schema: WebhookReceived } },
    },
    401: problem("The request isn't signed by Resend, or its timestamp is out of tolerance."),
    502: problem("The alert could not be sent: Resend tries again later."),
    503: problem("The webhook's signing secret isn't set."),
    ...problemResponses,
  },
});

export function webhooksRoutes({ secret, alertSender, now = Date.now }: WebhooksDeps): OpenAPIHono {
  return new OpenAPIHono().openapi(resendEvent, async (c) => {
    if (!secret) throw new WebhookNotConfiguredError();
    const id = c.req.header("svix-id") ?? "";
    const timestamp = c.req.header("svix-timestamp") ?? "";
    const signature = c.req.header("svix-signature") ?? "";
    const at = now();
    // Anyone can call this, so what can be refused without the body is
    // refused before it is read: the answer is the same 401, at less cost.
    const declared = Number(c.req.header("content-length") ?? 0);
    if (!id || !signature || !withinTolerance(timestamp, at) || declared > MAX_BODY_BYTES) {
      refuse();
    }
    const body = await c.req.text();
    if (new TextEncoder().encode(body).byteLength > MAX_BODY_BYTES) refuse();
    if (!(await verifySvixSignature({ secret, id, timestamp, signature, body, now: at }))) {
      refuse();
    }

    let event: unknown;
    try {
      event = JSON.parse(body);
    } catch {
      event = undefined;
    }
    // One line per event: its type and reason, nothing personal.
    console.log(`Resend event: ${eventType(event)} ${eventReason(event)}`);
    const alert = toAlert(event);
    if (alert) {
      try {
        await alertSender.send(alert);
      } catch (error) {
        console.error(`Resend alert not sent: ${loggableError(error)}`);
        throw new AlertNotSentError();
      }
    }
    return c.json({ received: true as const }, 200);
  });
}

function refuse(): never {
  console.warn("Resend webhook refused: not signed");
  throw new WebhookNotSignedError();
}

class WebhookNotSignedError extends AppError {
  readonly type = "about:blank";
  readonly title = "Unauthorized";
  readonly status = 401;

  constructor() {
    super("The request isn't signed by Resend.");
  }
}

// Names the variable that is missing, never its value.
class WebhookNotConfiguredError extends AppError {
  readonly type = "about:blank";
  readonly title = "Service Unavailable";
  readonly status = 503;

  constructor() {
    super("The webhook is not configured: set RESEND_WEBHOOK_SECRET.");
  }
}
