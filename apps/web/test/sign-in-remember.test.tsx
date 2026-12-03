import { createApiClient } from "@paste-and-taste/api-client";
import { renderToString } from "react-dom/server";
import { expect, it } from "vitest";
import { messagesFor } from "../src/i18n/i18n.ts";
import { readPending } from "../src/sign-in/relay.ts";
import { type SignInDeps, sendCode, signIn } from "../src/sign-in/sign-in.ts";
import { SignInView } from "../src/sign-in/sign-in-view.tsx";

// "Mantener la sesión iniciada", ticked or not on the email step, from the
// code it sends to the code it signs in with: through the pending cookie and
// the code step's hidden field, as a browser with no JavaScript carries it.
// What rememberMe does to the session cookie is the API's, tested there.

const actions = {
  sendCode: "/_serverFn/send-code",
  signIn: "/_serverFn/sign-in",
  changeAddress: "/_serverFn/change-address",
  signOut: "/_serverFn/sign-out",
};

function api() {
  const bodies: unknown[] = [];
  const setCookies: string[] = [];
  const deps: SignInDeps = {
    client: createApiClient({
      baseUrl: "http://api.test",
      fetch: async (request) => {
        bodies.push(await request.json());
        return Response.json({ sent: true, user: { id: "u1", email: "ana@example.com" } });
      },
    }),
    headers: {},
    appendSetCookie: (cookie) => setCookies.push(cookie),
    now: () => 1_700_000_000_000,
    shown: true,
    origin: "http://localhost:5173",
  };
  return { deps, bodies, setCookies };
}

it.each([true, false])("a code sign-in started with the box ticked %s", async (ticked) => {
  const { deps, bodies, setCookies } = api();

  await sendCode(deps, { lang: "es", email: "ana@example.com", remember: ticked });
  const pending = readPending(setCookies.at(-1)?.split(";")[0]);
  const html = renderToString(
    <SignInView
      lang="es"
      messages={messagesFor("es")}
      session={{ kind: "signed-out" }}
      pending={pending}
      error={undefined}
      step={undefined}
      next={undefined}
      byInvitation={false}
      actions={actions}
      passkeySignIn={null}
      passkeyRegister={null}
      passkeyUsed={false}
      passkeyFirst={null}
    />,
  );
  // What the code form sends: a field named remember, as the browser would.
  const form =
    new RegExp(`<form[^>]*action="${actions.signIn}"[^>]*>(.*?)</form>`).exec(html)?.[1] ?? "";
  const sent = /<input type="hidden" name="remember" value="([^"]*)"\/>/.exec(form)?.[1];
  await signIn(deps, { lang: "es", code: "123456", remember: sent === "on", pending });

  expect(bodies.at(-1)).toEqual({ email: "ana@example.com", code: "123456", rememberMe: ticked });
});
