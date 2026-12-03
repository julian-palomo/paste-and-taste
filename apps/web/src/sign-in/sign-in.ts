import { type ApiClient, ApiError, ApiUnreachableError } from "@paste-and-taste/api-client";
import type { Language } from "../i18n/i18n.ts";
import { type FormResult, relayed } from "../session/relay.ts";
import { clearPasskeyMarkCookie, passkeyMarkCookie } from "./passkey-mark.ts";
import {
  afterSignIn,
  clearPendingCookie,
  codeError,
  type Pending,
  passkeyError,
  pendingCookie,
  registrationError,
  type SignInErrorKind,
  signInError,
} from "./relay.ts";

// The work of each sign-in server function, with no Start import, so tests
// call it with a client and a fake fetch. `headers` are the browser's, from
// relayHeaders; each Set-Cookie the API answers with goes to appendSetCookie
// unchanged, and from there to the browser. `shown` is signInShown for this
// environment: where it is false, every function calls nothing. `origin` is
// the page's, which says whether the site is served over HTTPS.
export type SignInDeps = {
  client: ApiClient;
  headers: Record<string, string>;
  appendSetCookie: (cookie: string) => void;
  now: () => number;
  shown: boolean;
  origin: string;
};

const notFound = { notFound: true } as const;

const secure = (deps: SignInDeps) => ({ secure: new URL(deps.origin).protocol === "https:" });
// Where the sign-in isn't shown, a passkey function fails without calling
// the API; the page isn't there to show it.
const notShownPasskey = { ok: false, error: "unreachable" } as const;

type WebAuthnJson = Record<string, unknown>;

// The browser's answer to a ceremony, as the JSON text it crossed in. The API
// checks its shape itself; anything that isn't a JSON object fails here.
function parseAnswer(text: string): WebAuthnJson | undefined {
  try {
    const value: unknown = JSON.parse(text);
    return typeof value === "object" && value !== null && !Array.isArray(value)
      ? (value as WebAuthnJson)
      : undefined;
  } catch {
    return undefined;
  }
}
type PasskeyResult<T> = ({ ok: true } & T) | { ok: false; error: SignInErrorKind };

// How long after a code the address step refuses to send another.
const RESEND_WAIT_MS = 60_000;

// The sign-in page's address, with what it needs in its query: a step, an
// error, and the page to go back to after signing in.
function page(
  lang: Language,
  query: { step?: string; error?: SignInErrorKind; next?: string | undefined } = {},
): string {
  const params = new URLSearchParams();
  for (const [name, value] of Object.entries(query)) if (value) params.set(name, value);
  const search = params.toString();
  return `/${lang}/sign-in${search ? `?${search}` : ""}`;
}
const withError = (lang: Language, error: SignInErrorKind, next?: string) =>
  page(lang, { error, next });

const call = ({ headers, appendSetCookie }: SignInDeps) => relayed(headers, appendSetCookie);

export async function sendCode(
  deps: SignInDeps,
  input: {
    lang: Language;
    email: string;
    // "Mantener la sesión iniciada", from the email step's box or the code
    // step's hidden field; the pending cookie keeps it for the code step.
    remember: boolean;
    pending?: Pending | undefined;
    next?: string | undefined;
  },
): Promise<FormResult> {
  if (!deps.shown) return notFound;
  const { lang, email, pending, next } = input;
  const remember = input.remember ? { remember: true as const } : {};
  if (pending?.sentAt !== undefined && deps.now() - pending.sentAt < RESEND_WAIT_MS) {
    return { redirect: withError(lang, "too-soon", next) };
  }
  try {
    // The email goes out in the page's language.
    await deps.client.post("/login/code", { ...call(deps), body: { email, language: lang } });
  } catch (error) {
    // The typed address stays, so the field shows it again.
    deps.appendSetCookie(pendingCookie({ email, ...remember }, secure(deps)));
    return { redirect: withError(lang, codeError(error), next) };
  }
  // Another code for the address that already had one: "Enviar otro código".
  // A code to another address, from a second tab, is that address's first.
  const resent = pending?.sentAt !== undefined && pending.email === email;
  deps.appendSetCookie(
    pendingCookie(
      { email, sentAt: deps.now(), ...(resent ? { resent } : {}), ...remember },
      secure(deps),
    ),
  );
  return { redirect: page(lang, { next }) };
}

export async function signIn(
  deps: SignInDeps,
  input: {
    lang: Language;
    code: string;
    remember: boolean;
    pending?: Pending | undefined;
    next?: string | undefined;
  },
): Promise<FormResult> {
  if (!deps.shown) return notFound;
  const { lang, code, remember, pending, next } = input;
  // The pending cookie lasts 15 minutes; past that, the address is gone.
  if (pending?.sentAt === undefined) return { redirect: withError(lang, "start-again", next) };
  try {
    await deps.client.post("/login/sign-in", {
      ...call(deps),
      body: { email: pending.email, code, rememberMe: remember },
    });
  } catch (error) {
    return { redirect: withError(lang, signInError(error), next) };
  }
  deps.appendSetCookie(clearPendingCookie(secure(deps)));
  return { redirect: afterSignIn(lang, next, "code") };
}

export function changeAddress(
  deps: SignInDeps,
  { lang, next }: { lang: Language; next?: string | undefined },
): FormResult {
  if (!deps.shown) return notFound;
  deps.appendSetCookie(clearPendingCookie(secure(deps)));
  return { redirect: page(lang, { next }) };
}

export async function signOut(deps: SignInDeps, { lang }: { lang: Language }): Promise<FormResult> {
  if (!deps.shown) return notFound;
  try {
    await deps.client.post("/login/sign-out", call(deps));
  } catch (error) {
    // A 401 means there was no session: the user is signed out either way.
    if (!(error instanceof ApiError && error.status === 401)) {
      return { redirect: withError(lang, signInError(error)) };
    }
  }
  return { redirect: page(lang) };
}

export type Session =
  | { kind: "signed-in"; user: { id: string; email: string; name: string }; hasPasskey: boolean }
  | { kind: "signed-out" }
  | { kind: "unreachable" };

export async function readSession(deps: SignInDeps): Promise<Session> {
  if (!deps.shown) return { kind: "signed-out" };
  try {
    const { user, hasPasskey } = await deps.client.get("/login/session", call(deps));
    return { kind: "signed-in", user, hasPasskey };
  } catch (error) {
    // A 401 is no session, a state and not an error.
    if (error instanceof ApiError && error.status === 401) return { kind: "signed-out" };
    if (error instanceof ApiError || error instanceof ApiUnreachableError) {
      return { kind: "unreachable" };
    }
    // Anything else is a bug here, not a state of the API.
    throw error;
  }
}

export async function passkeyRegistrationOptions(
  deps: SignInDeps,
): Promise<PasskeyResult<{ options: WebAuthnJson }>> {
  if (!deps.shown) return notShownPasskey;
  try {
    return {
      ok: true,
      options: await deps.client.post("/login/passkey/registration-options", call(deps)),
    };
  } catch (error) {
    return { ok: false, error: registrationError(error) };
  }
}

export async function registerPasskey(
  deps: SignInDeps,
  { responseJson }: { responseJson: string },
): Promise<PasskeyResult<object>> {
  if (!deps.shown) return notShownPasskey;
  const response = parseAnswer(responseJson);
  if (!response) return { ok: false, error: "passkey-not-created" };
  try {
    await deps.client.post("/login/passkey/registration", { ...call(deps), body: { response } });
    deps.appendSetCookie(passkeyMarkCookie(secure(deps)));
    return { ok: true };
  } catch (error) {
    return { ok: false, error: registrationError(error) };
  }
}

export async function passkeySignInOptions(
  deps: SignInDeps,
): Promise<PasskeyResult<{ options: WebAuthnJson }>> {
  if (!deps.shown) return notShownPasskey;
  try {
    return {
      ok: true,
      options: await deps.client.post("/login/passkey/sign-in-options", call(deps)),
    };
  } catch (error) {
    return { ok: false, error: passkeyError(error) };
  }
}

export async function passkeySignIn(
  deps: SignInDeps,
  { responseJson, rememberMe }: { responseJson: string; rememberMe: boolean },
): Promise<PasskeyResult<object>> {
  if (!deps.shown) return notShownPasskey;
  const response = parseAnswer(responseJson);
  if (!response) return { ok: false, error: "passkey-failed" };
  try {
    await deps.client.post("/login/passkey/sign-in", {
      ...call(deps),
      body: { response, rememberMe },
    });
    deps.appendSetCookie(passkeyMarkCookie(secure(deps)));
    return { ok: true };
  } catch (error) {
    // A 401 is a passkey the API doesn't know, or a check that failed (an
    // expired challenge too): the passkey-first page would only fail again.
    if (error instanceof ApiError && error.status === 401) {
      deps.appendSetCookie(clearPasskeyMarkCookie(secure(deps)));
    }
    return { ok: false, error: passkeyError(error) };
  }
}
