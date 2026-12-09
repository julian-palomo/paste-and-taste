import { AppEnvironment } from "../config/config.schema.ts";

// What a Resend webhook event may become: the alert that leaves the app's
// systems, and the log line. Resend's events (resend.com/docs/webhooks/emails,
// read 8 Dec 2026) hold `type`, `created_at` and `data`, which has the email's
// `email_id`, `to`, `subject`, `tags` (an object of name and value), and for a
// bounce `bounce` (`type`, `subType`, `message`, `diagnosticCode`), for a
// failure `failed.reason`. Only short words leave: never `to`, `from`,
// `subject`, `bounce.message` or `diagnosticCode`, and a field that isn't a
// short word becomes "other" or "unknown", so an address or free text inside
// one can't leave either.

// The events that need the owner; any other type gets 200 and no alert.
const ALERTED = new Set([
  "email.failed",
  "email.bounced",
  "email.delivery_delayed",
  "email.complained",
  "email.suppressed",
]);

export type Alert = {
  type: string;
  reason: string;
  environment: string;
  at: string;
  emailId: string;
};

const WORD = /^[A-Za-z0-9_-]{1,64}$/;
const TYPE = /^[a-z_]{1,20}\.[a-z_]{1,30}$/;
const MOMENT = /^\d{4}-\d{2}-\d{2}T[\d:.]{5,15}Z$/;

const record = (value: unknown): Record<string, unknown> =>
  typeof value === "object" && value !== null ? (value as Record<string, unknown>) : {};
const word = (value: unknown) => (typeof value === "string" && WORD.test(value) ? value : "other");

// The event's type, for the log: "unknown" when it isn't one.
export function eventType(event: unknown): string {
  const { type } = record(event);
  return typeof type === "string" && TYPE.test(type) ? type : "unknown";
}

// The reason, from what each kind of event carries; "none" when it carries none.
export function eventReason(event: unknown): string {
  const data = record(record(event).data);
  if (data.bounce !== undefined) {
    const bounce = record(data.bounce);
    return `${word(bounce.type)}/${word(bounce.subType)}`;
  }
  if (data.failed !== undefined) return word(record(data.failed).reason);
  return "none";
}

// The alert for an event that needs the owner, or nothing.
export function toAlert(event: unknown): Alert | undefined {
  const type = eventType(event);
  if (!ALERTED.has(type)) return undefined;
  const { created_at: createdAt, data } = record(event);
  const { email_id: emailId, tags } = record(data);
  const environment = AppEnvironment.safeParse(record(tags).environment);
  return {
    type,
    reason: eventReason(event),
    environment: environment.success ? environment.data : "unknown",
    at: typeof createdAt === "string" && MOMENT.test(createdAt) ? createdAt : "unknown",
    emailId: typeof emailId === "string" && WORD.test(emailId) ? emailId : "unknown",
  };
}
