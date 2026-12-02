import { type FormEvent, useEffect, useState } from "react";
import type { Language, Messages } from "../i18n/i18n.ts";
import { Button } from "../pieces/button.tsx";
import {
  createPasskey as createPasskeyFlow,
  signInWithPasskey as signInWithPasskeyFlow,
} from "./passkey-flow.ts";
import { PasskeySignInForm } from "./passkey-view.tsx";
import { afterSignIn } from "./relay.ts";
import {
  passkeyRegistrationOptionsFn,
  passkeySignInFn,
  passkeySignInOptionsFn,
  registerPasskeyFn,
} from "./sign-in.functions.ts";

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

const createCredential = async (optionsJson: string) =>
  asJson(
    await navigator.credentials.create({
      publicKey: PublicKeyCredential.parseCreationOptionsFromJSON(
        JSON.parse(optionsJson) as PublicKeyCredentialCreationOptionsJSON,
      ),
    }),
  );

const signInWithPasskey = (rememberMe: boolean) =>
  signInWithPasskeyFlow({
    getOptions: () => passkeySignInOptionsFn(),
    get: getCredential,
    signIn: (responseJson) => passkeySignInFn({ data: { responseJson, rememberMe } }),
  });

const createPasskey = () =>
  createPasskeyFlow({
    getOptions: () => passkeyRegistrationOptionsFn(),
    create: createCredential,
    register: (responseJson) => registerPasskeyFn({ data: { responseJson } }),
  });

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
  if (!supported) return null;

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    // "Mantener la sesión iniciada" is the email step's box, in the code's
    // form: the page has no other (test/sign-in-view.test.tsx checks there is
    // one). Read it by its name; a box missing here signs in without it.
    const box = document.querySelector<HTMLInputElement>('input[type="checkbox"][name="remember"]');
    const rememberMe = box?.checked === true;
    const result = await signInWithPasskey(rememberMe);
    window.location.assign(
      result.ok
        ? afterSignIn(lang, next, "passkey")
        : `/${lang}/sign-in?${new URLSearchParams({ error: result.error, ...(next ? { next } : {}) })}`,
    );
  }

  return <PasskeySignInForm messages={messages} onSubmit={onSubmit} />;
}

export function PasskeyRegister({ lang, messages }: { lang: Language; messages: Messages }) {
  const supported = useSupported();
  if (!supported) return null;

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const result = await createPasskey();
    window.location.assign(
      `/${lang}/sign-in?step=${result.ok ? "passkey-added" : `passkey&error=${result.error}`}`,
    );
  }

  return (
    <form onSubmit={onSubmit} className="w-full">
      <Button kind="main" type="submit" wide>
        {messages.signInCreatePasskey}
      </Button>
    </form>
  );
}
