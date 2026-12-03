import { createApiClient } from "@paste-and-taste/api-client";
import { createServerFn } from "@tanstack/react-start";
import {
  appendResponseHeader,
  getRequestHeader,
  setResponseStatus,
} from "@tanstack/react-start/server";
import { withConfig } from "../config/config.middleware.ts";
import type { WebConfig } from "../config/config.ts";
import { type Language, parseLanguage } from "../i18n/i18n.ts";
import { formResponse, relayHeaders } from "../session/relay.ts";
import { avatarFor } from "../session/signed-in-user.ts";
import { signInShown } from "../sign-in/sign-in-shown.ts";
import { type AccountDeps, deleteAccount, readAccount, signInAgain } from "./account.ts";

// The account's server functions: each wires the browser's request to the
// work in account.ts and hands the API's cookies back. They answer where the
// login runs, by the sign-in's rule: each is an address of its own, so each
// checks it, and elsewhere a GET answers 404 and so does a form.

function deps(
  context: { config: WebConfig; origin: string },
  appendSetCookie: (cookie: string) => void,
): AccountDeps {
  const { baseUrl, fetch } = context.config.api;
  return {
    client: createApiClient(fetch ? { baseUrl, fetch } : { baseUrl }),
    // Start types the names it knows; these two are ordinary headers.
    headers: relayHeaders((name) => getRequestHeader(name as "cookie")),
    appendSetCookie,
    shown: signInShown(context.config.environment),
    origin: context.origin,
  };
}

const toResponse = (cookie: string) => appendResponseHeader("set-cookie", cookie);

// The account page's and the question's data: who is signed in, and the
// avatar for the header. It only reads.
export const getAccountPage = createServerFn({ method: "GET" })
  .middleware([withConfig])
  .handler(async ({ context }) => {
    const state = await readAccount(deps(context, toResponse));
    if (state.kind === "not-shown") setResponseStatus(404);
    return {
      state,
      origin: context.origin,
      account: state.kind === "not-shown" ? undefined : avatarFor(state),
    };
  });

// The page after a delete reads no session: there is none left.
export const getAccountDeletedPage = createServerFn({ method: "GET" })
  .middleware([withConfig])
  .handler(async ({ context }) => {
    const shown = signInShown(context.config.environment);
    if (!shown) setResponseStatus(404);
    return { shown, origin: context.origin };
  });

// The form's language comes with it; anything else goes back in English.
const langOf = (form: FormData): Language => parseLanguage(String(form.get("lang"))) ?? "en";

// The delete, sent from the question: a POST, never a link.
export const deleteAccountForm = createServerFn({ method: "POST" })
  .middleware([withConfig])
  .validator((form: FormData) => form)
  .handler(async ({ data, context }) => {
    const cookies: string[] = [];
    const result = await deleteAccount(
      deps(context, (cookie) => cookies.push(cookie)),
      { lang: langOf(data) },
    );
    return formResponse(result, cookies);
  });

export const signInAgainForm = createServerFn({ method: "POST" })
  .middleware([withConfig])
  .validator((form: FormData) => form)
  .handler(async ({ data, context }) => {
    const cookies: string[] = [];
    const result = await signInAgain(
      deps(context, (cookie) => cookies.push(cookie)),
      { lang: langOf(data) },
    );
    return formResponse(result, cookies);
  });
