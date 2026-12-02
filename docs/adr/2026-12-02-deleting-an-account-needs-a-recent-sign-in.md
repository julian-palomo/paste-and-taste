# Deleting an account needs a recent sign-in, and Better Auth deletes it

- **Status:** Accepted
- **Date:** 2026-12-02

## Context

The owner wants a user to be able to delete their account and everything in
it, from the app, after a confirmation (#128 for the API, #129 for the web).
A session can be 90 days old
([the record](2026-11-25-a-remembered-session-lasts-90-days.md)), and a
cookie can be left on a shared device or stolen, so the web's "are you sure?"
step alone doesn't show that the person asking is the account's owner.

Better Auth 1.7.27, the catalog's version, has its own deletion,
`auth.api.deleteUser`, off unless enabled. With no password, it accepts a
session that started within `session.freshAge`, one day by default, and
otherwise answers `SESSION_EXPIRED`. It deletes the user's sessions, auth
accounts and user row, expires the session cookies, and calls a
`beforeDelete` hook after those checks and before any row goes. The foreign
keys' cascade takes passkeys and recipes. It leaves the rows that name the
user with no foreign key: a pending sign-in code, a passkey challenge holding
the user's id, the address's count of codes, and the address on the invited
list.

## Decision

`DELETE /login/account` deletes the signed-in user's account through Better
Auth's deletion, and the proof of intent is a **recent sign-in**: a session
that started within the last day. An older one gets 403, and the user signs
in again, with a code or a passkey, and retries. The rows nothing cascades
from are deleted in `beforeDelete`
(`apps/api/src/login/account-leftovers.repository.ts`).

## Alternatives considered

- **A fresh sign-in code sent to the address.** It spends a code from the
  daily ceiling of 40, and needs a second route or a code type Better Auth's
  email OTP doesn't have.
- **Nothing beyond the session.** A stolen or forgotten cookie could delete
  the account.
- **Deleting the leftovers after Better Auth's deletion.** If they then
  failed, the user would be gone with nothing to retry from, and an address
  on the invited list would stay until the owner removed it.
- **A module of its own, `DELETE /account`.** Cleaner if account routes
  multiply, but Better Auth, which owns the account's rows, lives only in the
  login module, and it would be a module of one route.

## Consequences

- A user kept signed in for longer than a day signs in again before
  deleting; the web (#129) handles the 403.
- `session.freshAge` is written out in `apps/api/src/login/auth.ts`, so an
  upgrade can't change it; registering a passkey uses the same window.
- A table that names a user without a foreign key adds its delete to
  `deleteAccountLeftovers`. `apps/api/test/delete-account.test.ts` scans every
  table for the user's id and address after a deletion, so a table it
  forgets fails that test once the test makes a row there.
- A backup taken before a deletion (#106) still holds the account until the
  copy itself goes, so a copy's retention bounds how long a deleted account
  survives, and restoring one must not bring a deleted account back.
