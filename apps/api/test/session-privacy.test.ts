import { Client } from "pg";
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { createPasskeyDevice } from "./authenticator.ts";
import {
  cookieHeader,
  json,
  LOGIN_SETTINGS,
  loginApp,
  recordingSender,
  setCookies,
} from "./login-helpers.ts";
import { startTestPostgres, type TestPostgres } from "./postgres.ts";

// A session keeps no IP address and no browser: the app never reads them
// (docs/adr/2026-12-02-sessions-keep-no-ip-or-browser.md).

const SESSION = "better-auth.session_token";
const BROWSER = "Mozilla/5.0 (a test browser)";
const ceremony = (challenge: string) => ({
  challenge,
  rpId: LOGIN_SETTINGS.PASSKEY_RP_ID,
  origin: LOGIN_SETTINGS.PASSKEY_ORIGIN,
});

let postgres: TestPostgres;

beforeAll(async () => {
  postgres = await startTestPostgres();
});

afterAll(async () => {
  await postgres.stop();
});

afterEach(() => {
  vi.useRealTimers();
});

type SessionRow = { ip_address: string | null; user_agent: string | null; expires_ms: number };

// The row of the session a response's cookie names. The cookie holds the
// token, a dot and its signature.
async function sessionOf(response: Response): Promise<SessionRow | undefined> {
  const cookie = setCookies(response).get(SESSION) ?? "";
  const value = decodeURIComponent(cookie.slice(cookie.indexOf("=") + 1, cookie.indexOf(";")));
  const token = value.slice(0, value.indexOf("."));
  const client = new Client({ connectionString: postgres.connectionString });
  await client.connect();
  try {
    const { rows } = await client.query<SessionRow>(
      `select ip_address, user_agent, extract(epoch from expires_at)::float8 * 1000 as expires_ms
         from session where token = $1`,
      [token],
    );
    return rows[0];
  } finally {
    await client.end();
  }
}

let next = 0;
function someone() {
  next += 1;
  return {
    email: `private-${next}@example.com`,
    headers: { "cf-connecting-ip": `203.0.113.${next}`, "user-agent": BROWSER },
  };
}

async function signInWithCode() {
  const { email, headers } = someone();
  const recorder = recordingSender();
  const app = loginApp(postgres, recorder.sender);
  await app.request("/login/code", json({ email }, headers));
  const signedIn = await app.request(
    "/login/sign-in",
    json({ email, code: recorder.lastCodeFor(email), rememberMe: true }, headers),
  );
  return { app, headers, signedIn };
}

async function signInWithPasskey() {
  const { app, headers, signedIn } = await signInWithCode();
  const cookie = cookieHeader(signedIn);
  const device = createPasskeyDevice();
  const registration = await app.request("/login/passkey/registration-options", {
    method: "POST",
    headers: { ...headers, cookie },
  });
  const { challenge } = (await registration.json()) as { challenge: string };
  await app.request(
    "/login/passkey/registration",
    json(
      { response: device.register(ceremony(challenge)) },
      { ...headers, cookie: `${cookie}; ${cookieHeader(registration)}` },
    ),
  );
  const options = await app.request("/login/passkey/sign-in-options", {
    method: "POST",
    headers,
  });
  const signIn = (await options.json()) as { challenge: string };
  const signedInWithPasskey = await app.request(
    "/login/passkey/sign-in",
    json(
      { response: device.signIn(ceremony(signIn.challenge)), rememberMe: true },
      { ...headers, cookie: cookieHeader(options) },
    ),
  );
  return { app, headers, signedIn: signedInWithPasskey };
}

describe.each([
  ["a code", signInWithCode],
  ["a passkey", signInWithPasskey],
])("a session made by signing in with %s", (_, signIn) => {
  it("keeps no IP address and no browser", async () => {
    const { signedIn } = await signIn();

    expect(signedIn.status).toBe(200);
    expect(await sessionOf(signedIn)).toMatchObject({ ip_address: null, user_agent: null });
  });

  it("still keeps neither once it is renewed", async () => {
    const { app, headers, signedIn } = await signIn();
    const before = await sessionOf(signedIn);
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(Date.now() + 2 * 24 * 60 * 60 * 1000);

    const renewed = await app.request("/login/session", {
      headers: { ...headers, cookie: cookieHeader(signedIn) },
    });
    const after = await sessionOf(signedIn);

    expect(renewed.status).toBe(200);
    expect(after?.expires_ms).toBeGreaterThan(before?.expires_ms ?? Number.POSITIVE_INFINITY);
    expect(after).toMatchObject({ ip_address: null, user_agent: null });
  });
});

// Started in a hook, which vitest.config.ts gives the time PGlite needs.
describe("the migration that clears the sessions made before", () => {
  let older: TestPostgres;
  let after: Record<string, unknown>[];

  beforeAll(async () => {
    older = await startTestPostgres("0006_drop-time-and-servings-text");
    const client = new Client({ connectionString: older.connectionString });
    await client.connect();
    try {
      await client.query(
        "insert into \"user\" (id, name, email) values ('cook', 'Cook', 'cook@example.com')",
      );
      await client.query(
        `insert into session (id, expires_at, token, updated_at, ip_address, user_agent, user_id)
         values ('kept', '2027-01-01', 'a-token', '2026-12-01', '203.0.113.9', $1, 'cook')`,
        [BROWSER],
      );

      await older.migrateRest();

      after = (await client.query("select * from session")).rows;
    } finally {
      await client.end();
    }
  });

  afterAll(async () => {
    await older.stop();
  });

  it("leaves no IP address and no browser in them, and the rest as it was", () => {
    expect(after).toEqual([
      expect.objectContaining({
        id: "kept",
        token: "a-token",
        user_id: "cook",
        expires_at: new Date("2027-01-01T00:00:00"),
        ip_address: null,
        user_agent: null,
      }),
    ]);
  });
});
