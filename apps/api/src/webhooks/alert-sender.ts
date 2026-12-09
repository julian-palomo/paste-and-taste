import { type AppConfig, ConfigError } from "../config/config.schema.ts";
import { AppError } from "../errors/app-error.ts";
import type { Alert } from "./resend-event.ts";

export type { Alert } from "./resend-event.ts";

// How an alert reaches the owner. The route knows only this type
// (docs/adr/2026-12-08-alerts-on-failed-sign-in-emails.md).
export type AlertSender = { send(alert: Alert): Promise<void> };

// The Worker's send_email binding (wrangler.jsonc), as much of it as this
// uses: its structured send. Read in src/worker.ts, the only file that knows
// Workers, and passed to createApp.
export type AlertEmailBinding = {
  send(message: { to: string; from: string; subject: string; text: string }): Promise<unknown>;
};

const FROM = "Paste & Taste alerts <alerts@pasteandtaste.app>";

// For the owner, so in English. What happened and where to look, never who
// it happened to.
function alertEmail(alert: Alert): { subject: string; text: string } {
  return {
    subject: `Paste & Taste: ${alert.type} in ${alert.environment}`,
    text: [
      `Event: ${alert.type}`,
      `Reason: ${alert.reason}`,
      `Environment: ${alert.environment}`,
      `Time: ${alert.at}`,
      `Resend email id: ${alert.emailId}`,
      "",
      "Find it in Resend's dashboard, Emails, by its id.",
      "",
    ].join("\n"),
  };
}

// An email from the Worker through Cloudflare to the owner's verified
// address: free, and it doesn't go through Resend, so it arrives when Resend
// is what fails.
function createEmailAlertSender({
  binding,
  to,
}: {
  binding: AlertEmailBinding;
  to: string;
}): AlertSender {
  return {
    async send(alert) {
      await binding.send({ to, from: FROM, ...alertEmail(alert) });
    },
  };
}

// Development only: prints the alert in the API's terminal.
const consoleAlertSender: AlertSender = {
  send: async (alert) => {
    const { subject, text } = alertEmail(alert);
    console.log(`${subject}\n${text}`);
  },
};

// Which sender runs where. With the owner's address and the binding, the
// alert goes by email; without them, development prints it, and anywhere
// else the API refuses to start rather than drop an alert.
export function chooseAlertSender(
  config: Pick<AppConfig, "APP_ENV" | "ALERT_EMAIL_TO">,
  binding: AlertEmailBinding | undefined,
): AlertSender {
  if (config.ALERT_EMAIL_TO && binding) {
    return createEmailAlertSender({ binding, to: config.ALERT_EMAIL_TO });
  }
  if (config.APP_ENV === "development") return consoleAlertSender;
  throw new ConfigError(
    `The alert on failed sign-in emails needs ${config.ALERT_EMAIL_TO ? "the ALERT_EMAIL binding" : "ALERT_EMAIL_TO"} in ${config.APP_ENV} (docs/deploying-the-api.md).`,
  );
}

// The alert couldn't be handed over: a 5xx, so Resend tries again later.
export class AlertNotSentError extends AppError {
  readonly type = "about:blank";
  readonly title = "Bad Gateway";
  readonly status = 502;

  constructor() {
    super("The alert could not be sent. Try again later.");
  }
}
