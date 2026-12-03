# A mark in the browser that a passkey was used here

- **Status:** Accepted
- **Date:** 2026-12-03

## Context

No browser tells a site, on page load, whether the device has a passkey for
it: WebAuthn keeps that from sites on purpose. Passkey autofill (#144) shows a
passkey only once the email field has the focus, so the sign-in page can't
open with the passkey for someone who has one.

The owner, on 3 Dec 2026: "Guardamos en ese navegador una marca que dice aquí
se entró con llave. No dice quién eres. CLAROOO VAMOS A GUARDAR ESO! Se puede
contar en la página de privacidad".

Until now the app's cookies were only the login's and the web app's own for a
sign-in in progress or a recipe's draft
([staying signed in](2026-11-24-staying-signed-in.md) covers the session and
its box).

## Decision

After someone signs in with a passkey, or creates one, in a browser, the web
app keeps a cookie there, `passkey_used=1`, that says only that a passkey was
used here: no address, no id. With it, the sign-in page opens with the passkey
as its one main button, and the email step one tap away (#148).

- It lasts a year, renewed at each passkey sign-in: a passkey outlives a
  session, and someone who signs in a few times a year should still get it.
  Chrome caps a cookie at 400 days.
- It goes when the API refuses a passkey sign-in with 401 and when the account
  is deleted. A 401 is a passkey the API doesn't know, or a check that failed,
  an expired or replaced challenge included; that case clears a mark that was
  right, costs one visit on the email step, and the next passkey sign-in sets
  it again.
- It stays on a cancelled passkey (the page can't tell a cancel from no passkey
  here), on choosing the email instead, and on signing out.
- It is `HttpOnly`, `SameSite=Lax`, `Secure` over HTTPS, and never sent to the
  API.

## Alternatives considered

- **localStorage.** Only JavaScript reads it, so the server would render the
  email step and the page would change once the script ran: the flicker the
  owner rejects (`DESIGN.md`, section 6).
- **No mark.** The page can't put the passkey first, and the autofill only
  shows it after a tap on the field.
- **Immediate UI mode** (Chrome 149): it asks the browser from a button press,
  and rejects quietly where the device has no passkey. Chrome only, not stated
  for Chrome on Android, no WebKit position; with the mark it would only spare
  a stale mark one cancelled dialog.
- **An API that tells an unknown passkey from a failed check**, so only the
  first clears the mark: an API change for a rare case.

## Consequences

- The app has one cookie that isn't needed to sign in: the privacy page names
  it, and the qualified review before launch says whether it needs consent
  (`docs/product.md`).
- The sign-in page reads the mark on the server, so it renders the right step
  from the first byte.
- A mark on a shared computer tells the next person only that a passkey was
  used there, not whose.
