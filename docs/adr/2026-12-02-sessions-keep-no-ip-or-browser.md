# A session keeps no IP address or browser

- **Status:** Accepted
- **Date:** 2026-12-02

## Context

Better Auth 1.7.27, the catalog's version, writes the IP address and the
browser (the `user-agent` header) of the request into every session it
makes: `createSession` in `better-auth/dist/db/internal-adapter.mjs`, lines
294-295, the one place either is written. Every sign-in goes through it: a
code (`plugins/email-otp/routes.mjs`, lines 407 and 423) and a passkey
(`@better-auth/passkey/dist/index.mjs`, line 594). Renewing a session writes
only its expiry (`api/routes/session.mjs`, lines 201-204).

Nothing in the app reads either column. The privacy page listed both, with a
reason, only because they were kept, and the owner chose to stop keeping
them (#139).

The app's own limits on codes and sign-ins read `cf-connecting-ip` from the
request themselves (`clientIp`, `apps/api/src/login/login.routes.ts`) and
keep it under a key in `request_limit`; they don't use the session's column.

## Decision

A session keeps no IP address and no browser:

- `advanced.ipAddress.disableIpTracking` stops Better Auth reading an IP:
  `getIP` returns `null` at once (`@better-auth/core/dist/utils/ip.mjs`,
  line 218);
- a `databaseHooks.session.create.before` hook writes `null` into both
  columns of every new session (Better Auth would write `""`);
- the API passes Better Auth only the request's cookies, and the web app no
  longer relays `user-agent` to the API;
- migration `0007` sets both columns to `null` in the sessions made before.
  It runs after the deploy that brings this, so no session the older code
  makes is left with them.

Better Auth's description of the option warns: "⚠︎ This is a security risk
and it may expose your application to abuse"
(`@better-auth/core/dist/types/init-options.d.mts`, line 256). The warning
names no feature. What the installed code shows is that `getIP` is read only
by `createSession`, by Better Auth's rate limiter
(`api/rate-limiter/index.mjs`), which the app turns off
(`rateLimit: { enabled: false }`, `apps/api/src/login/auth.ts`), and by the
captcha plugin, which the app doesn't use. So the abuse the option exposes
the app to is the loss of a limit the app already replaced with its own.

## Alternatives considered

- **Keep them and say so on the privacy page**, as #137 did. It describes the
  data instead of not collecting it, for columns nothing reads.
- **The hook alone, without the option.** The columns would hold `null` all
  the same, but Better Auth would still read an IP on every sign-in, and a
  later reader of `getIP` would get it without anyone deciding so.
- **Better Auth's `""` instead of `null`.** New sessions and those `0007`
  clears would then hold different empties for the same absence.

## Consequences

- A list of a user's sessions can't show where or on which device each one
  was made. Showing that would be a new decision, with the privacy page's
  text changed to match.
- An upgrade of Better Auth that adds a reader of `getIP`, or another writer
  of the two columns, has to be checked against this record.
  `apps/api/test/session-privacy.test.ts` fails if a sign-in or a renewal
  writes either column again.
- The IP is still kept by the limits' counts, which are deleted within two
  days, and by preview's per-request logs, for 7 days; the privacy page says
  both.
