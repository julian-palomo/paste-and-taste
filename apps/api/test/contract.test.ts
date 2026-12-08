import { createHmac } from "node:crypto";
import { readFileSync } from "node:fs";
import { Validator } from "@cfworker/json-schema";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createApp } from "../src/app.ts";
import { createPasskeyDevice } from "./authenticator.ts";
import { cookieHeader, json, LOGIN_SETTINGS, recordingSender } from "./login-helpers.ts";
import { startTestPostgres, type TestPostgres } from "./postgres.ts";

// The committed document, not one generated here: the contract is what
// clients were built against.
const document = JSON.parse(readFileSync(new URL("../openapi.json", import.meta.url), "utf8"));
// A real Postgres, so the routes that touch the database answer their success.
let postgres: TestPostgres;
beforeAll(async () => {
  postgres = await startTestPostgres();
});
afterAll(async () => {
  await postgres.stop();
});
// The login's settings and a sender that keeps the codes, so the login
// routes can succeed too.
const recorder = recordingSender();
// A made-up signing secret, so the webhook's request can be signed below.
const WEBHOOK_SECRET = `whsec_${Buffer.from("contract-webhook-secret").toString("base64")}`;
const app = createApp(
  { APP_ENV: "development", ...LOGIN_SETTINGS, RESEND_WEBHOOK_SECRET: WEBHOOK_SECRET },
  { connectionString: () => postgres.connectionString },
  { codeSender: recorder.sender },
);

type Operation = { responses: Record<string, DocumentedResponse> };
type DocumentedResponse = { content?: Record<string, { schema: object }> };

type SuccessfulRequest = { path: string; init?: RequestInit };

// Signs in a new address with a code and returns its cookies, for the
// operations that need a session.
let signIns = 0;
// Each from its own IP: they all count against the login's per-IP limits, and
// enough of them from one IP would be refused with 429.
async function signedInCookie(): Promise<string> {
  signIns += 1;
  const email = `contract-${signIns}@example.com`;
  const ip = { "cf-connecting-ip": `198.18.0.${signIns}` };
  await app.request("/login/code", json({ email }, ip));
  const code = recorder.lastCodeFor(email) ?? "";
  return cookieHeader(
    await app.request("/login/sign-in", json({ email, code, rememberMe: false }, ip)),
  );
}

const PASSKEY_SITE = {
  rpId: LOGIN_SETTINGS.PASSKEY_RP_ID,
  origin: LOGIN_SETTINGS.PASSKEY_ORIGIN,
};

// Signs in, asks for registration options and has a software device answer
// them: the registration request, not yet sent.
async function passkeyRegistration() {
  const session = await signedInCookie();
  const options = await app.request("/login/passkey/registration-options", {
    method: "POST",
    headers: { cookie: session },
  });
  const { challenge } = (await options.json()) as { challenge: string };
  const device = createPasskeyDevice();
  return {
    device,
    cookie: `${session}; ${cookieHeader(options)}`,
    response: device.register({ challenge, ...PASSKEY_SITE }),
  };
}

const RECIPE = {
  title: "Gazpacho",
  language: "es",
  servings: null,
  time: null,
  ingredients: [{ name: "tomate", quantity: "1", unit: "kg" }],
  steps: ["Triturar y enfriar."],
  source: null,
  icon: null,
};

// Signs in and adds a recipe: the cookie and the recipe's id.
async function signedInWithRecipe(): Promise<{ cookie: string; id: string }> {
  const cookie = await signedInCookie();
  const added = await app.request("/recipes", json(RECIPE, { cookie }));
  return { cookie, id: ((await added.json()) as { id: string }).id };
}

// A request meant to succeed for each operation, keyed "<method> <path>" as
// the document writes them. Every operation needs one: its path requested as
// written (a `{id}` left in, no body, no login) would get an error, which the
// `default` response accepts, and the success schema would go unchecked. When
// `init` has no method, the operation's is used. An operation that needs
// state first (a code, a session) gets a function that prepares it.
const successfulRequests: Record<string, SuccessfulRequest | (() => Promise<SuccessfulRequest>)> = {
  "get /health": { path: "/health" },
  "get /wake": { path: "/wake" },
  "post /login/code": { path: "/login/code", init: json({ email: "contract-code@example.com" }) },
  "post /login/sign-in": async () => {
    const email = "contract-sign-in@example.com";
    await app.request("/login/code", json({ email }));
    const code = recorder.lastCodeFor(email) ?? "";
    return { path: "/login/sign-in", init: json({ email, code, rememberMe: true }) };
  },
  "get /login/session": async () => ({
    path: "/login/session",
    init: { headers: { cookie: await signedInCookie() } },
  }),
  "post /login/sign-out": async () => ({
    path: "/login/sign-out",
    init: { headers: { cookie: await signedInCookie() } },
  }),
  // Signed as Resend signs it, through Svix, with Node's own HMAC. A delivered
  // email needs no alert, so it answers 200 with nothing sent.
  "post /webhooks/resend": () => {
    const body = JSON.stringify({
      type: "email.delivered",
      created_at: new Date().toISOString(),
      data: { email_id: "contract-email", tags: { environment: "development" } },
    });
    const timestamp = String(Math.floor(Date.now() / 1000));
    const key = Buffer.from(WEBHOOK_SECRET.slice("whsec_".length), "base64");
    const signature = createHmac("sha256", key)
      .update(`msg_contract.${timestamp}.${body}`)
      .digest("base64");
    return Promise.resolve({
      path: "/webhooks/resend",
      init: {
        method: "POST",
        headers: {
          "content-type": "application/json",
          "svix-id": "msg_contract",
          "svix-timestamp": timestamp,
          "svix-signature": `v1,${signature}`,
        },
        body,
      },
    });
  },
  "delete /login/account": async () => ({
    path: "/login/account",
    init: { headers: { cookie: await signedInCookie() } },
  }),
  "post /login/passkey/registration-options": async () => ({
    path: "/login/passkey/registration-options",
    init: { headers: { cookie: await signedInCookie() } },
  }),
  "post /login/passkey/registration": async () => {
    const { cookie, response } = await passkeyRegistration();
    return { path: "/login/passkey/registration", init: json({ response }, { cookie }) };
  },
  "post /login/passkey/sign-in-options": { path: "/login/passkey/sign-in-options" },
  "get /recipes": async () => ({
    path: "/recipes",
    init: { headers: { cookie: await signedInCookie() } },
  }),
  "post /recipes": async () => ({
    path: "/recipes",
    init: json(RECIPE, { cookie: await signedInCookie() }),
  }),
  "get /recipes/{id}": async () => {
    const { cookie, id } = await signedInWithRecipe();
    return { path: `/recipes/${id}`, init: { headers: { cookie } } };
  },
  "put /recipes/{id}": async () => {
    const { cookie, id } = await signedInWithRecipe();
    return {
      path: `/recipes/${id}`,
      init: { ...json({ ...RECIPE, servings: 4 }, { cookie }), method: "PUT" },
    };
  },
  "delete /recipes/{id}": async () => {
    const { cookie, id } = await signedInWithRecipe();
    return { path: `/recipes/${id}`, init: { headers: { cookie } } };
  },
  "post /login/passkey/sign-in": async () => {
    const { cookie, response, device } = await passkeyRegistration();
    await app.request("/login/passkey/registration", json({ response }, { cookie }));
    const options = await app.request("/login/passkey/sign-in-options", { method: "POST" });
    const { challenge } = (await options.json()) as { challenge: string };
    const answer = device.signIn({ challenge, ...PASSKEY_SITE });
    return {
      path: "/login/passkey/sign-in",
      init: json({ response: answer, rememberMe: false }, { cookie: cookieHeader(options) }),
    };
  },
};

const operations = Object.entries(
  document.paths as Record<string, Record<string, Operation>>,
).flatMap(([path, item]) =>
  Object.entries(item).map(([method, operation]) => ({
    key: `${method} ${path}`,
    path,
    method,
    operation,
  })),
);

// A schema from the document, with the document's components beside it so
// its `#/components/schemas/...` references resolve.
function validate(schema: object, body: unknown) {
  return new Validator({ ...schema, components: document.components }, "2020-12").validate(body);
}

// Read as text, so a success the document gives no body, such as a 204, can
// be checked to be empty.
async function bodyAndType(response: Response) {
  const contentType = (response.headers.get("content-type") ?? "").split(";")[0] ?? "";
  const text = await response.text();
  return { contentType, text, body: text === "" ? undefined : JSON.parse(text) };
}

describe("the real application against the committed document", () => {
  it("documents at least one operation", () => {
    expect(operations.length).toBeGreaterThan(0);
  });

  it.each(operations)("$method $path answers as documented", async ({ key, method, operation }) => {
    const entry = successfulRequests[key];
    if (!entry) {
      throw new Error(`no successful request for ${key}: add one to successfulRequests`);
    }
    const request = typeof entry === "function" ? await entry() : entry;

    const response = await app.request(request.path, {
      method: method.toUpperCase(),
      ...request.init,
    });
    const { contentType, text, body } = await bodyAndType(response);
    // Only a 2xx the operation documents by its number. Never fall back to
    // `default`: it is Problem Details, so any error would pass.
    const documented = response.ok ? operation.responses[String(response.status)] : undefined;
    if (!documented) {
      throw new Error(
        `${key} answered ${response.status}, not a documented success: ${JSON.stringify(body)}`,
      );
    }
    // A success documented with no content must answer nothing at all.
    if (!documented.content) {
      expect(text, `${key} documents no body for ${response.status}`).toBe("");
      return;
    }
    const schema = documented.content[contentType]?.schema;

    expect(schema, `no schema for ${response.status} ${contentType}`).toBeDefined();
    expect(validate(schema as object, body).errors).toEqual([]);
  });

  it("names only operations the document has", () => {
    const documented = operations.map(({ key }) => key);

    expect(Object.keys(successfulRequests).filter((key) => !documented.includes(key))).toEqual([]);
  });

  it("answers an unknown route with the documented Problem Details", async () => {
    const response = await app.request("/no-such-route");
    const { contentType, body } = await bodyAndType(response);

    expect(contentType).toBe("application/problem+json");
    expect(validate({ $ref: "#/components/schemas/ProblemDetails" }, body).errors).toEqual([]);
  });
});
