import { createApiClient } from "@paste-and-taste/api-client";
import { describe, expect, it } from "vitest";
import {
  type AccountDeps,
  deleteAccount,
  parseDeleteError,
  readAccount,
  signInAgain,
} from "../src/account/account.ts";
import { initialOf, readSignedInUser } from "../src/session/signed-in-user.ts";

// What the web app's server relays to the API about the browser.
const browser = {
  cookie: "better-auth.session_token=abc",
  "cf-connecting-ip": "203.0.113.7",
};

// Two cookies with their attributes, as the API's Set-Cookie writes them: the
// session cleared by a delete or a sign-out.
const first = "better-auth.session_token=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0";
const second = "better-auth.dont_remember=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0";

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": status < 400 ? "application/json" : "application/problem+json" },
  });
const problem = (status: number) =>
  json({ type: "about:blank", title: "Error", status, detail: "Detail." }, status);
const empty = (status: number) => new Response(null, { status });
const withCookies = (response: Response) => {
  response.headers.append("Set-Cookie", first);
  response.headers.append("Set-Cookie", second);
  return response;
};
const signedIn = () =>
  json({ user: { id: "u1", email: "cook@example.com", name: "cook@example.com" } });

// An API that answers each request with `answer`, and keeps each request.
function api(answer: (request: Request) => Response | Promise<Response>, shown = true) {
  const requests: Request[] = [];
  const setCookies: string[] = [];
  const deps: AccountDeps = {
    client: createApiClient({
      baseUrl: "http://api.test",
      fetch: async (request) => {
        requests.push(request);
        return answer(request);
      },
    }),
    headers: browser,
    appendSetCookie: (cookie) => setCookies.push(cookie),
    shown,
    origin: "http://localhost:5173",
  };
  return { deps, requests, setCookies };
}

const unreachable = () => {
  throw new TypeError("fetch failed");
};

describe("initialOf", () => {
  it.each([
    ["cook@example.com", "C"],
    ["ángela@example.com", "Á"],
    ["9lives@example.com", "9"],
  ])("of %s is %s", (email, initial) => {
    expect(initialOf(email)).toBe(initial);
  });
});

describe("readSignedInUser", () => {
  it("gives the address of whoever is signed in", async () => {
    const { deps, requests } = api(signedIn);

    expect(await readSignedInUser(deps)).toEqual({ kind: "ok", email: "cook@example.com" });
    expect(requests[0]?.headers.get("cookie")).toBe(browser.cookie);
    expect(requests[0]?.headers.get("cf-connecting-ip")).toBe(browser["cf-connecting-ip"]);
  });

  it("is signed out on a 401, and unreachable on another error or no answer", async () => {
    expect(await readSignedInUser(api(() => problem(401)).deps)).toEqual({ kind: "signed-out" });
    expect(await readSignedInUser(api(() => problem(500)).deps)).toEqual({ kind: "unreachable" });
    expect(await readSignedInUser(api(unreachable).deps)).toEqual({ kind: "unreachable" });
  });

  it("hands a renewed session's cookies back, unchanged and in order", async () => {
    const { deps, setCookies } = api(() => withCookies(signedIn()));

    await readSignedInUser(deps);

    expect(setCookies).toEqual([first, second]);
  });
});

describe("readAccount", () => {
  it("gives the address, and calls nothing where the login doesn't run", async () => {
    const { deps } = api(signedIn);
    const hidden = api(signedIn, false);

    expect(await readAccount(deps)).toEqual({ kind: "ok", email: "cook@example.com" });
    expect(await readAccount(hidden.deps)).toEqual({ kind: "not-shown" });
    expect(hidden.requests).toHaveLength(0);
  });

  // Opening the account page or the question only reads: cancelling, or never
  // posting the form, deletes nothing.
  it("only reads the session, never deletes", async () => {
    const { deps, requests } = api(signedIn);

    await readAccount(deps);
    await readAccount(deps);

    expect(requests.map((r) => `${r.method} ${new URL(r.url).pathname}`)).toEqual([
      "GET /login/session",
      "GET /login/session",
    ]);
  });
});

describe("deleteAccount", () => {
  it("deletes through the API and goes to the page after, with the cookies that sign out", async () => {
    const { deps, requests, setCookies } = api(() => withCookies(empty(204)));

    const result = await deleteAccount(deps, { lang: "es" });

    expect(requests.map((r) => `${r.method} ${new URL(r.url).pathname}`)).toEqual([
      "DELETE /login/account",
    ]);
    expect(requests[0]?.headers.get("cookie")).toBe(browser.cookie);
    expect(requests[0]?.headers.get("cf-connecting-ip")).toBe(browser["cf-connecting-ip"]);
    expect(result).toEqual({ redirect: "/es/account/deleted" });
    // The API's cookies that sign out, then the passkey mark, gone with the
    // passkeys the account had.
    expect(setCookies).toEqual([
      first,
      second,
      "passkey_used=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0",
    ]);
  });

  it("with no session, goes to the sign-in and back to the question", async () => {
    const result = await deleteAccount(api(() => problem(401)).deps, { lang: "en" });

    expect(result).toEqual({ redirect: "/en/sign-in?next=%2Fen%2Faccount%2Fdelete" });
  });

  it("with a session older than a day, goes back to the question, which says to sign in again", async () => {
    const result = await deleteAccount(api(() => problem(403)).deps, { lang: "en" });

    expect(result).toEqual({ redirect: "/en/account/delete?error=sign-in-again" });
  });

  it.each([
    ["an API error", () => problem(500), "api-error"],
    ["no answer", unreachable, "unreachable"],
  ])("on %s, goes back to the question with its error", async (_, answer, kind) => {
    const result = await deleteAccount(api(answer).deps, { lang: "es" });

    expect(result).toEqual({ redirect: `/es/account/delete?error=${kind}` });
  });

  it("calls nothing where the login doesn't run", async () => {
    const { deps, requests } = api(() => empty(204), false);

    expect(await deleteAccount(deps, { lang: "en" })).toEqual({ notFound: true });
    expect(requests).toHaveLength(0);
  });
});

describe("signInAgain", () => {
  // Signed out first: the sign-in sends a signed-in user with `next` straight
  // back, so the question would come back unchanged.
  it.each([
    ["signed out", () => withCookies(json({ signedOut: true }))],
    ["already signed out", () => withCookies(problem(401))],
  ])("once %s, goes to the sign-in and back to the question", async (_, answer) => {
    const { deps, requests, setCookies } = api(answer);

    const result = await signInAgain(deps, { lang: "es" });

    expect(requests.map((r) => `${r.method} ${new URL(r.url).pathname}`)).toEqual([
      "POST /login/sign-out",
    ]);
    expect(result).toEqual({ redirect: "/es/sign-in?next=%2Fes%2Faccount%2Fdelete" });
    expect(setCookies).toEqual([first, second]);
  });

  it.each([
    ["an API error", () => problem(500), "api-error"],
    ["no answer", unreachable, "unreachable"],
  ])(
    "on %s, still signed in, goes back to the question with its error",
    async (_, answer, kind) => {
      const result = await signInAgain(api(answer).deps, { lang: "en" });

      expect(result).toEqual({ redirect: `/en/account/delete?error=${kind}` });
    },
  );

  it("calls nothing where the login doesn't run", async () => {
    const { deps, requests } = api(() => empty(200), false);

    expect(await signInAgain(deps, { lang: "en" })).toEqual({ notFound: true });
    expect(requests).toHaveLength(0);
  });
});

describe("parseDeleteError", () => {
  it.each(["sign-in-again", "unreachable", "api-error"] as const)("keeps %s", (kind) => {
    expect(parseDeleteError(kind)).toBe(kind);
  });

  it.each([undefined, "", "other", 3])("drops %s", (value) => {
    expect(parseDeleteError(value)).toBeUndefined();
  });
});
