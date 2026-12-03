// The passkey mark: a cookie of the web app's own that says only that a
// passkey was used in this browser, with no address and no id, so the
// sign-in page can open with the passkey (docs/adr/2026-12-03-a-mark-that-a-passkey-was-used-here.md).
// The web app's server sets and reads it, and relayHeaders never sends it to
// the API. The privacy page says how long it lasts: keep the two in step.

const MARK = "passkey_used";
export const PASSKEY_MARK_MAX_AGE_S = 365 * 24 * 60 * 60;

// Secure only where the page is served over HTTPS: on http://localhost, where
// development runs, a browser may not keep a Secure cookie.
type CookieOptions = { secure: boolean };
const attributes = ({ secure }: CookieOptions) =>
  `Path=/; HttpOnly; SameSite=Lax${secure ? "; Secure" : ""}`;

export const passkeyMarkCookie = (options: CookieOptions) =>
  `${MARK}=1; ${attributes(options)}; Max-Age=${PASSKEY_MARK_MAX_AGE_S}`;

// The same name and attributes as the cookie it deletes, already expired.
export const clearPasskeyMarkCookie = (options: CookieOptions) =>
  `${MARK}=; ${attributes(options)}; Max-Age=0`;

export function readPasskeyMark(cookieHeader: string | undefined): boolean {
  return (cookieHeader ?? "").split(";").some((part) => part.trim() === `${MARK}=1`);
}
