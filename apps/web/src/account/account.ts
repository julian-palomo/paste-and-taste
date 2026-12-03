import { ApiError, ApiUnreachableError } from "@paste-and-taste/api-client";
import type { Language } from "../i18n/i18n.ts";
import { type FormResult, relayed } from "../session/relay.ts";
import { readSignedInUser, type SessionDeps } from "../session/signed-in-user.ts";
import { clearPasskeyMarkCookie } from "../sign-in/passkey-mark.ts";

// The work of each account server function, with no Start import, so tests
// call it with a client and a fake fetch. Where `shown` is false, the login
// doesn't run, and each function calls nothing.
// `origin` is the page's, which says whether the site is served over HTTPS.
export type AccountDeps = SessionDeps & { shown: boolean; origin: string };

const DELETE_ERRORS = ["sign-in-again", "unreachable", "api-error"] as const;
export type DeleteError = (typeof DELETE_ERRORS)[number];

// The question's ?error=, from its address: anything else is no error.
export function parseDeleteError(value: unknown): DeleteError | undefined {
  return DELETE_ERRORS.find((kind) => kind === value);
}

const questionPage = (lang: Language) => `/${lang}/account/delete`;
const withError = (lang: Language, error: DeleteError) =>
  `${questionPage(lang)}?${new URLSearchParams({ error })}`;
const signInBackToQuestion = (lang: Language) =>
  `/${lang}/sign-in?${new URLSearchParams({ next: questionPage(lang) })}`;

// The API's side or no usable answer (docs/adr/2026-11-23-api-unreachable-error.md).
// Anything else is a bug here.
function failure(error: unknown): DeleteError {
  if (error instanceof ApiError) return "api-error";
  if (error instanceof ApiUnreachableError) return "unreachable";
  throw error;
}

// Loading the account page or the question only reads the session: nothing
// is deleted until the question's form is posted.
export async function readAccount(deps: AccountDeps) {
  if (!deps.shown) return { kind: "not-shown" as const };
  return readSignedInUser(deps);
}

// DELETE /login/account answers 204 and clears the session cookies, which go
// back to the browser, so it is signed out on the page after. A 403 is a
// session that started more than a day ago (#128): the question then asks to
// sign in again.
export async function deleteAccount(
  deps: AccountDeps,
  { lang }: { lang: Language },
): Promise<FormResult> {
  if (!deps.shown) return { notFound: true };
  try {
    await deps.client.delete("/login/account", relayed(deps.headers, deps.appendSetCookie));
    // Its passkeys went with it: the sign-in page no longer opens with one.
    deps.appendSetCookie(
      clearPasskeyMarkCookie({ secure: new URL(deps.origin).protocol === "https:" }),
    );
    return { redirect: `/${lang}/account/deleted` };
  } catch (error) {
    if (error instanceof ApiError && error.status === 401) {
      return { redirect: signInBackToQuestion(lang) };
    }
    if (error instanceof ApiError && error.status === 403) {
      return { redirect: withError(lang, "sign-in-again") };
    }
    return { redirect: withError(lang, failure(error)) };
  }
}

// Signs out, then opens the sign-in with the question as `next`. Never the
// sign-in while still signed in: its loader sends a signed-in user with
// `next` straight back, so the question would return unchanged.
export async function signInAgain(
  deps: AccountDeps,
  { lang }: { lang: Language },
): Promise<FormResult> {
  if (!deps.shown) return { notFound: true };
  try {
    await deps.client.post("/login/sign-out", relayed(deps.headers, deps.appendSetCookie));
  } catch (error) {
    // A 401 means there was no session: signed out either way.
    if (!(error instanceof ApiError && error.status === 401)) {
      return { redirect: withError(lang, failure(error)) };
    }
  }
  return { redirect: signInBackToQuestion(lang) };
}
