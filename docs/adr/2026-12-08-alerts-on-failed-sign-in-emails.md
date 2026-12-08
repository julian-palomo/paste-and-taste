# The owner is alerted when a sign-in email fails, by an email from Cloudflare

- **Status:** Accepted
- **Date:** 2026-12-08

## Context

The Resend record ([2026-11-25](2026-11-25-resend-for-the-sign-in-code.md))
owed an alert on failed and bounced sign-in emails once the login was
deployed, and the record that deployed it
([2026-12-01](2026-12-01-the-login-runs-in-preview.md)) left it to its own
issue (#154). Resend asks to keep the bounce rate under 4% and may pause
sending above it, so one bounced address matters while the app has a handful
of users, and a friend who never gets a code is how the owner would find out
otherwise.

Resend reports each email's fate to a webhook endpoint, signed through Svix:
`email.failed`, `email.bounced`, `email.delivery_delayed`,
`email.complained` and `email.suppressed` are the ones that need the owner.
Its free plan has one endpoint ([pricing](https://resend.com/pricing), read
4 Dec 2026), and that endpoint hears every email the account sends, every
environment's.

## Decision

- **The route.** `POST /webhooks/resend` on the API, where the login runs. It
  checks the Svix signature over the raw body by hand with Web Crypto, with
  Standard Webhooks' 5 minutes of tolerance either way, before reading a
  word of it; anything unsigned gets 401. It answers 200 only once the alert
  is handed over, and 502 when it can't be, so Resend's retries are the
  queue: an alert may arrive twice, and nothing keeps them apart.
- **How the alert travels: an email from the Worker through Cloudflare**, to
  the owner's address verified as a destination, the owner's choice of
  8 Dec 2026. It is free on every plan and needs no new account
  ([destination addresses](https://developers.cloudflare.com/email-service/configuration/destination-addresses/),
  read 4 Dec 2026), and it doesn't go through Resend, so it still arrives
  when Resend itself is what fails. The address is a secret,
  `ALERT_EMAIL_TO`, and the signing secret is `RESEND_WEBHOOK_SECRET`; where
  the route runs outside development, the API refuses to start without
  either, naming it.
- **What the alert may hold:** the event, its reason (`bounce.type` and
  `bounce.subType`, or `failed.reason`, each kept only if it is a short word
  of letters, digits, `_` and `-`), the environment, the time, and Resend's
  `email_id`, with which the owner finds the email in Resend's dashboard.
  Never the address, the subject or the provider's free-text message: the
  alert leaves the app's systems. The log has one line per event, its type
  and reason.
- **Which environment sent it:** each sign-in email carries a tag,
  `environment`, with `development`, `preview` or `production`.
- **Where the endpoint lives:** preview, where the login runs. The day
  production's login opens, the endpoint's address moves to production's
  API, which then alerts for every environment, tagged; production then
  needs the `send_email` binding and the two secrets.

## Alternatives considered

- **An email through Resend.** No new setup, but it can't report Resend's
  own quota, suspension or outage, and each alert spends the daily 100 the
  codes use.
- **A Workers Logs monitor.** Cloudflare's monitors were in beta on
  4 Dec 2026, and neither the changelog nor the post said which plan has them
  or how often they run.
- **A push to the phone** (Pushover, a one-time $4.99 and a new account; or
  ntfy, whose topic name is its only protection). Faster to notice, but a new
  company receives what the app sends, and the privacy page would name it.

## Consequences

- The owner sets two secrets and a webhook in Resend before the merge that
  brings this to preview, or preview's API won't start
  (`docs/deploying-the-api.md`, "Watching it").
- An alert arrives as an email in the owner's inbox within minutes, not as a
  page; it says what happened and where to look, never who it happened to.
- The route is in the OpenAPI document like every route, though only Resend
  calls it.
