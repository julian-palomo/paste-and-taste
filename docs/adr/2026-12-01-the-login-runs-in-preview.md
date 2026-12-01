# The login runs in preview, from one rule, and production waits for launch

- **Status:** Accepted
- **Date:** 2026-12-01

## Context

The login and a user's recipes ran only in development. The API mounted
`/login` and `/recipes` where `APP_ENV` was `development`, and the web app
showed the sign-in and the recipe pages through checks of its own,
`signInShown` and `recipesShown`, kept in step with the API by a comment.

What deploying it needed was already decided:

- sign-up by invitation and a daily ceiling on codes
  ([the record](2026-11-26-sign-up-by-invitation.md)), since preview's address
  is public;
- Workers Paid once the login is deployed
  ([the record](2026-11-25-workers-free-until-login-ships.md));
- Resend sending from `pasteandtaste.app`
  ([the record](2026-11-30-the-sign-in-code-comes-from-the-root-domain.md));
- both Workers on the app's domain
  ([the record](2026-11-25-the-apps-own-domain.md)).

A passkey belongs to a site, its RP ID, which must be the host of the page
that runs the ceremony or a registrable suffix of it
([WebAuthn, RP ID](https://www.w3.org/TR/webauthn-2/#rp-id)). The page is the
web app's.

[The Resend record](2026-11-25-resend-for-the-sign-in-code.md) said the issue
that deploys the login adds the webhook that alerts on failed and bounced
emails. #94, that issue, leaves the webhook out.

## Decision

The login and the recipes run in **development and preview**, and
production keeps them off until the owner decides at launch.

- **One rule.** Where they run is one function, `loginRunsIn`
  (`apps/api/src/login/login-environments.ts`). The API reads it, and so does
  the web app, through the API package's `./login-environments` export.
  `apps/web/test/login-environments.test.ts` fails when the two disagree.
- **Deployed settings.** Outside development the API refuses to start without
  `BETTER_AUTH_SECRET`, `RESEND_API_KEY`, `PASSKEY_RP_ID` and
  `PASSKEY_ORIGIN`, naming each one missing.
- **Passkeys.** A passkey belongs to its environment's web host:
  `preview.pasteandtaste.app` in preview.
- **Smoke.** The deploy's smoke asks `/login/session` with no cookie: 401 on
  preview, 404 on production.
- **Resend webhook.** It is its own issue, not part of this deploy.

The owner chose it on 1 Dec 2026.

## Alternatives considered

- **Production too.** The app isn't launched and nobody is invited there.
  It would add a database to migrate, and a second claim on Resend's 100
  emails a day, for nothing yet.
- **Two lists kept in step by a test,** as `signUpByInvitation` is with
  `SIGN_UP`. A test catches the drift, but only after someone writes it; one
  rule leaves nothing to drift.
- **The rule in `@paste-and-taste/api-client`.** The API would then depend on
  the client, which already depends on the API: a cycle between the two
  workspaces.
- **`pasteandtaste.app` as the RP ID.** A passkey made on preview would then
  be offered on production's page, where no account knows it.
- **Starting without the settings,** as development does, with a login route
  answering 503 naming the missing one. A deploy that lacked a secret would
  pass `/health` and fail only at the first sign-in.

## Consequences

- The web app's server depends on `@paste-and-taste/api` at runtime, for that
  one file, which imports nothing.
- Before the merge, the owner moves the account to Workers Paid, migrates
  preview's database, invites an address there and sets preview's two
  secrets (`docs/deploying-the-api.md`, section 7). The daily cron now
  deletes preview's expired login rows.
- Preview's per-request logs now carry login requests, with their cookies.
  Whether Cloudflare redacts `cookie` and `set-cookie` there is checked once,
  after the first sign-in, as [the logs record](2026-11-25-logs-in-workers-logs.md)
  set out. If it doesn't, preview's per-request logs go off, with a new record.
- Turning production on means adding it to `loginRunsIn`, with its passkey
  vars, its secrets, its migrations and its invited list.
- Until the webhook's issue, failed and bounced emails are read in Resend's
  dashboard.
