import { describe, expect, it } from "vitest";
import { createPasskey, goAfterPasskey, signInWithPasskey } from "../src/sign-in/passkey-flow.ts";

// The two ceremonies with the browser's part faked: options and answers are
// JSON text, and the WebAuthn call resolves to the credential's JSON, to
// null, or rejects (a cancelled or refused ceremony).
const options = async () => ({ ok: true as const, optionsJson: '{"challenge":"c"}' });
const ok = async () => ({ ok: true as const });
const cancelled = async () => {
  throw new DOMException("The operation was cancelled.", "NotAllowedError");
};

describe("createPasskey", () => {
  it("registers the credential the browser created", async () => {
    const seen: string[] = [];

    const result = await createPasskey({
      getOptions: options,
      create: async (optionsJson) => {
        seen.push(optionsJson);
        return '{"id":"k"}';
      },
      register: async (responseJson) => {
        seen.push(responseJson);
        return { ok: true };
      },
    });

    expect(result).toEqual({ ok: true });
    expect(seen).toEqual(['{"challenge":"c"}', '{"id":"k"}']);
  });

  it.each([
    ["is cancelled", cancelled],
    ["gives no credential", async () => null],
  ])("when the browser's ceremony %s, is passkey-not-created", async (_, create) => {
    expect(await createPasskey({ getOptions: options, create, register: ok })).toEqual({
      ok: false,
      error: "passkey-not-created",
    });
  });

  it("passes on a failure to get the options", async () => {
    const result = await createPasskey({
      getOptions: async () => ({ ok: false, error: "too-many" }),
      create: async () => '{"id":"k"}',
      register: ok,
    });

    expect(result).toEqual({ ok: false, error: "too-many" });
  });
});

describe("signInWithPasskey", () => {
  it("signs in with the credential the browser gave", async () => {
    const result = await signInWithPasskey({
      getOptions: options,
      get: async () => '{"id":"k"}',
      signIn: async (responseJson) =>
        responseJson === '{"id":"k"}' ? { ok: true } : { ok: false, error: "passkey-failed" },
    });

    expect(result).toEqual({ ok: true });
  });

  it.each([
    ["is cancelled", cancelled],
    ["gives no credential", async () => null],
  ])("when the browser's ceremony %s, is passkey-failed", async (_, get) => {
    expect(await signInWithPasskey({ getOptions: options, get, signIn: ok })).toEqual({
      ok: false,
      error: "passkey-failed",
    });
  });
});

// The page shows its working state from the moment the browser hands over the
// passkey, before the API is asked; a cancel hands over nothing.
describe("handedOver", () => {
  it("comes between the browser's answer and the API, on a sign-in", async () => {
    const seen: string[] = [];

    await signInWithPasskey({
      getOptions: options,
      get: async () => {
        seen.push("browser");
        return '{"id":"k"}';
      },
      handedOver: () => seen.push("handed over"),
      signIn: async () => {
        seen.push("api");
        return { ok: true };
      },
    });

    expect(seen).toEqual(["browser", "handed over", "api"]);
  });

  it("comes between the browser's answer and the API, on a passkey created", async () => {
    const seen: string[] = [];

    await createPasskey({
      getOptions: options,
      create: async () => {
        seen.push("browser");
        return '{"id":"k"}';
      },
      handedOver: () => seen.push("handed over"),
      register: async () => {
        seen.push("api");
        return { ok: true };
      },
    });

    expect(seen).toEqual(["browser", "handed over", "api"]);
  });

  it("doesn't come on a cancel", async () => {
    const seen: string[] = [];

    await signInWithPasskey({
      getOptions: options,
      get: cancelled,
      handedOver: () => seen.push("handed over"),
      signIn: ok,
    });

    expect(seen).toEqual([]);
  });
});

// With no connection, the server function's call rejects after the passkey
// was handed over: it ends as "unreachable", so the page goes to its error
// instead of staying on "Entrando…".
describe("a call that rejects", () => {
  const offline = async () => {
    throw new TypeError("Failed to fetch");
  };

  it("signing in, is unreachable", async () => {
    expect(
      await signInWithPasskey({
        getOptions: options,
        get: async () => '{"id":"k"}',
        signIn: offline,
      }),
    ).toEqual({ ok: false, error: "unreachable" });
  });

  it("creating, is unreachable", async () => {
    expect(
      await createPasskey({
        getOptions: options,
        create: async () => '{"id":"k"}',
        register: offline,
      }),
    ).toEqual({ ok: false, error: "unreachable" });
  });
});

// Where a passkey's result goes: always another page, which ends the working
// state; nothing here can end it before.
describe("goAfterPasskey", () => {
  const assigned = (result: Parameters<typeof goAfterPasskey>[2], next?: string) => {
    const urls: string[] = [];
    goAfterPasskey("es", next, result, (url) => urls.push(url));
    return urls;
  };

  it("goes to the signed-in page, or the page asked for", () => {
    expect(assigned({ ok: true })).toEqual(["/es/sign-in"]);
    expect(assigned({ ok: true }, "/es/recipes")).toEqual(["/es/recipes"]);
  });

  it("goes to the sign-in with the error, keeping the page asked for", () => {
    expect(assigned({ ok: false, error: "unreachable" }, "/es/recipes")).toEqual([
      "/es/sign-in?error=unreachable&next=%2Fes%2Frecipes",
    ]);
  });
});
