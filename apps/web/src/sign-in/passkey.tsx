import { type FormEvent, useEffect, useRef, useState } from "react";
import type { Language, Messages } from "../i18n/i18n.ts";
import { Button } from "../pieces/button.tsx";
import {
  createPasskeyAutofill,
  EARLY_END_MS,
  MAX_OPTIONS,
  type PasskeyAutofill,
  passkeyButton,
  RENEW_AFTER_MS,
  wireAutofill,
} from "./passkey-autofill.ts";
import {
  createPasskey as createPasskeyFlow,
  type Result,
  signInWithPasskey as signInWithPasskeyFlow,
} from "./passkey-flow.ts";
import { PasskeyFirstForm, PasskeySignInForm } from "./passkey-view.tsx";
import { afterSignIn } from "./relay.ts";
import {
  passkeyRegistrationOptionsFn,
  passkeySignInFn,
  passkeySignInOptionsFn,
  registerPasskeyFn,
} from "./sign-in.functions.ts";
import { useWorking } from "./working.tsx";

// The passkey buttons. WebAuthn runs only in the browser, so they render
// nothing on the server and appear once JavaScript has run, and only where
// the browser can turn the API's JSON options into WebAuthn's own, with no
// library (Baseline 2025 on MDN, PublicKeyCredential.parseCreationOptionsFromJSON).
// The result is always a full page load, so the page shows it from the
// server: the signed-in state, or ?error=.

function useSupported(): boolean {
  const [supported, setSupported] = useState(false);
  useEffect(() => {
    setSupported(
      typeof PublicKeyCredential !== "undefined" &&
        typeof PublicKeyCredential.parseCreationOptionsFromJSON === "function" &&
        typeof PublicKeyCredential.parseRequestOptionsFromJSON === "function",
    );
  }, []);
  return supported;
}

// The browser's part of each ceremony: the API's options turned into
// WebAuthn's own, and the credential back as JSON text, or null when there is
// none. passkey-flow.ts decides what a failure is.
const asJson = (credential: Credential | null) =>
  credential instanceof PublicKeyCredential ? JSON.stringify(credential.toJSON()) : null;

const getCredential = async (optionsJson: string) =>
  asJson(
    await navigator.credentials.get({
      publicKey: PublicKeyCredential.parseRequestOptionsFromJSON(
        JSON.parse(optionsJson) as PublicKeyCredentialRequestOptionsJSON,
      ),
    }),
  );

// The autofill's request: conditional, so it waits for the person to pick a
// passkey from the email field's suggestions. The options' timeout (60 s by
// default) is left out: passkey-autofill.ts renews the options itself.
const getConditional = async (optionsJson: string, signal: AbortSignal) => {
  const { timeout: _, ...options } = JSON.parse(
    optionsJson,
  ) as PublicKeyCredentialRequestOptionsJSON;
  return asJson(
    await navigator.credentials.get({
      mediation: "conditional",
      publicKey: PublicKeyCredential.parseRequestOptionsFromJSON(options),
      signal,
    }),
  );
};

const conditionalAvailable = async () =>
  typeof PublicKeyCredential.isConditionalMediationAvailable === "function" &&
  (await PublicKeyCredential.isConditionalMediationAvailable());

// "Mantener la sesión iniciada" is the email step's box, in the code's form:
// the page has no other (test/sign-in-view.test.tsx checks there is one). Read
// by its name when the passkey answers; a box missing here signs in without it.
function rememberTicked(): boolean {
  const box = document.querySelector<HTMLInputElement>('input[type="checkbox"][name="remember"]');
  return box?.checked === true;
}

const createCredential = async (optionsJson: string) =>
  asJson(
    await navigator.credentials.create({
      publicKey: PublicKeyCredential.parseCreationOptionsFromJSON(
        JSON.parse(optionsJson) as PublicKeyCredentialCreationOptionsJSON,
      ),
    }),
  );

// `handedOver` starts the page's working state once the browser has given the
// passkey, before the API is asked.
const signInWithPasskey = (rememberMe: boolean, handedOver: () => void) =>
  signInWithPasskeyFlow({
    getOptions: () => passkeySignInOptionsFn(),
    get: getCredential,
    handedOver,
    signIn: (responseJson) => passkeySignInFn({ data: { responseJson, rememberMe } }),
  });

const createPasskey = (handedOver: () => void) =>
  createPasskeyFlow({
    getOptions: () => passkeyRegistrationOptionsFn(),
    create: createCredential,
    handedOver,
    register: (responseJson) => registerPasskeyFn({ data: { responseJson } }),
  });

// Either way in ends in a full page load, which shows the result.
function go(lang: Language, next: string | undefined, result: Result) {
  window.location.assign(
    result.ok
      ? afterSignIn(lang, next, "passkey")
      : `/${lang}/sign-in?${new URLSearchParams({ error: result.error, ...(next ? { next } : {}) })}`,
  );
}

// Passkey-first's button, rendered on the server too. Where the browser can,
// its submit runs the passkey; where it can't, or before JavaScript runs, the
// form opens the email step (passkey-view.tsx).
export function PasskeyFirst({
  lang,
  messages,
  next,
}: {
  lang: Language;
  messages: Messages;
  next: string | undefined;
}) {
  const supported = useSupported();
  const { working, dispatch } = useWorking();
  const signingIn = () =>
    dispatch({ type: "started", label: messages.workingSigningIn, on: "main" });

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    if (!supported) return;
    event.preventDefault();
    const result = await signInWithPasskey(rememberTicked(), signingIn);
    if (!result.ok) dispatch({ type: "failed" });
    go(lang, next, result);
  }

  return (
    <PasskeyFirstForm
      lang={lang}
      messages={messages}
      next={next}
      onSubmit={onSubmit}
      busy={working?.on === "main" ? working.label : undefined}
    />
  );
}

export function PasskeySignIn({
  lang,
  messages,
  next,
}: {
  lang: Language;
  messages: Messages;
  next: string | undefined;
}) {
  const supported = useSupported();
  const autofill = useRef<PasskeyAutofill | undefined>(undefined);
  const { working, dispatch } = useWorking();

  // The autofill starts when the email field gets the focus, never on load,
  // and stops while the tab is hidden (wireAutofill), within its budget.
  useEffect(() => {
    if (!supported) return;
    const current = createPasskeyAutofill(
      {
        available: conditionalAvailable,
        getOptions: () => passkeySignInOptionsFn(),
        get: getConditional,
        // The browser started it: the step's main button carries the words.
        handedOver: () =>
          dispatch({ type: "started", label: messages.workingSigningIn, on: "main" }),
        signIn: (responseJson) =>
          passkeySignInFn({ data: { responseJson, rememberMe: rememberTicked() } }),
        done: (result) => go(lang, next, result),
        now: Date.now,
        timer: {
          set: (run, ms) => window.setTimeout(run, ms),
          clear: (handle) => window.clearTimeout(handle as number),
        },
      },
      { renewAfterMs: RENEW_AFTER_MS, maxOptions: MAX_OPTIONS, earlyEndMs: EARLY_END_MS },
    );
    autofill.current = current;
    const email = document.querySelector<HTMLInputElement>('input[name="email"]');
    const unwire = wireAutofill(current, {
      visible: () => document.visibilityState === "visible",
      emailFocused: () => email !== null && document.activeElement === email,
      onVisibility: (run) => {
        document.addEventListener("visibilitychange", run);
        return () => document.removeEventListener("visibilitychange", run);
      },
      onEmailFocus: (run) => {
        email?.addEventListener("focus", run);
        return () => email?.removeEventListener("focus", run);
      },
    });
    return () => {
      autofill.current = undefined;
      unwire();
    };
  }, [supported, lang, next, dispatch, messages]);

  if (!supported) return null;

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const run = () =>
      signInWithPasskey(rememberTicked(), () =>
        dispatch({ type: "started", label: messages.workingSigningIn, on: "passkey" }),
      );
    const result = autofill.current ? await passkeyButton(autofill.current, run) : await run();
    if (!result.ok) dispatch({ type: "failed" });
    go(lang, next, result);
  }

  return (
    <PasskeySignInForm
      messages={messages}
      onSubmit={onSubmit}
      busy={working?.on === "passkey" ? working.label : undefined}
    />
  );
}

export function PasskeyRegister({ lang, messages }: { lang: Language; messages: Messages }) {
  const supported = useSupported();
  const { working, dispatch } = useWorking();
  if (!supported) return null;

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const result = await createPasskey(() =>
      dispatch({ type: "started", label: messages.workingCreating, on: "main" }),
    );
    if (!result.ok) dispatch({ type: "failed" });
    window.location.assign(
      `/${lang}/sign-in?step=${result.ok ? "passkey-added" : `passkey&error=${result.error}`}`,
    );
  }

  return (
    <form onSubmit={onSubmit} className="w-full">
      <Button
        kind="main"
        type="submit"
        wide
        busy={working?.on === "main" ? working.label : undefined}
      >
        {messages.signInCreatePasskey}
      </Button>
    </form>
  );
}
