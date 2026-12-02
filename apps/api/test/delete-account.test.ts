import { drizzle } from "drizzle-orm/node-postgres";
import { Client } from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { invite } from "../src/login/invited-address.repository.ts";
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

const SESSION = "better-auth.session_token";
const PASSKEY_SITE = { rpId: LOGIN_SETTINGS.PASSKEY_RP_ID, origin: LOGIN_SETTINGS.PASSKEY_ORIGIN };
const DELETE = { method: "DELETE" };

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

let postgres: TestPostgres;
let app: ReturnType<typeof loginApp>;
let recorder: ReturnType<typeof recordingSender>;

beforeAll(async () => {
  postgres = await startTestPostgres();
  recorder = recordingSender();
  app = loginApp(postgres, recorder.sender);
});

afterAll(async () => {
  await postgres.stop();
});

async function withClient<T>(work: (client: Client) => Promise<T>): Promise<T> {
  const client = new Client({ connectionString: postgres.connectionString });
  await client.connect();
  try {
    return await work(client);
  } finally {
    await client.end();
  }
}

// Every table the app has, read from the database, so a table added later is
// covered without editing these tests.
async function tables(client: Client): Promise<string[]> {
  const { rows } = await client.query<{ tablename: string }>(
    "select tablename from pg_tables where schemaname = 'public' order by tablename",
  );
  return rows.map((row) => row.tablename);
}

// How many rows of each table hold any of `values` anywhere in their text;
// tables with none are left out.
async function rowsNaming(...values: string[]): Promise<Record<string, number>> {
  return withClient(async (client) => {
    const found: Record<string, number> = {};
    const holds = values.map((_, i) => `strpos(t::text, $${i + 1}) > 0`).join(" or ");
    for (const table of await tables(client)) {
      const { rows } = await client.query<{ n: number }>(
        `select count(*)::int as n from ${client.escapeIdentifier(table)} t where ${holds}`,
        values,
      );
      const n = rows[0]?.n ?? 0;
      if (n > 0) found[table] = n;
    }
    return found;
  });
}

async function rowCounts(): Promise<Record<string, number>> {
  return withClient(async (client) => {
    const counts: Record<string, number> = {};
    for (const table of await tables(client)) {
      const { rows } = await client.query<{ n: number }>(
        `select count(*)::int as n from ${client.escapeIdentifier(table)}`,
      );
      counts[table] = rows[0]?.n ?? 0;
    }
    return counts;
  });
}

// A new user, signed in with a code through the login's own routes.
let next = 0;
async function signedIn() {
  next += 1;
  const email = `leaving-${next}@example.com`;
  const ip = { "cf-connecting-ip": `192.0.2.${next}` };
  await app.request("/login/code", json({ email }, ip));
  const response = await app.request(
    "/login/sign-in",
    json({ email, code: recorder.lastCodeFor(email), rememberMe: false }, ip),
  );
  const { user } = (await response.json()) as { user: { id: string } };
  return { id: user.id, email, ip, cookie: cookieHeader(response) };
}

describe("deleting an account", () => {
  it("leaves no row naming the user, and the old session is refused", async () => {
    const leaving = await signedIn();
    const { cookie, ip } = leaving;

    // A registered passkey.
    const device = createPasskeyDevice();
    const options = await app.request("/login/passkey/registration-options", {
      method: "POST",
      headers: { cookie, ...ip },
    });
    const { challenge } = (await options.json()) as { challenge: string };
    const registered = await app.request(
      "/login/passkey/registration",
      json(
        { response: device.register({ challenge, ...PASSKEY_SITE }) },
        { cookie: `${cookie}; ${cookieHeader(options)}`, ...ip },
      ),
    );
    expect(registered.status).toBe(200);
    // A registration challenge never answered, and a sign-in challenge asked
    // for while signed in: both keep the user's id.
    await app.request("/login/passkey/registration-options", {
      method: "POST",
      headers: { cookie, ...ip },
    });
    await app.request("/login/passkey/sign-in-options", {
      method: "POST",
      headers: { cookie, ...ip },
    });
    // A pending code and its count, a recipe, and an invitation sent again.
    await app.request("/login/code", json({ email: leaving.email }, ip));
    await app.request("/recipes", json(RECIPE, { cookie }));
    await withClient((client) => invite(drizzle(client), leaving.email));

    // Every table that keeps this user has a row of theirs. Not auth_account:
    // signing in with a code makes none.
    expect(Object.keys(await rowsNaming(leaving.id, leaving.email)).sort()).toEqual([
      "invited_address",
      "passkey",
      "recipe",
      "request_limit",
      "session",
      "user",
      "verification",
    ]);
    expect((await rowsNaming(leaving.id)).verification).toBe(2);

    const response = await app.request("/login/account", { ...DELETE, headers: { cookie } });

    expect(response.status).toBe(204);
    expect(await response.text()).toBe("");
    expect(setCookies(response).get(SESSION)).toMatch(/Max-Age=0/i);
    expect(await rowsNaming(leaving.id, leaving.email)).toEqual({});
    expect((await app.request("/login/session", { headers: { cookie } })).status).toBe(401);
    expect((await app.request("/recipes", { headers: { cookie } })).status).toBe(401);
  });

  it("leaves another user's account and recipes untouched", async () => {
    const staying = await signedIn();
    await app.request("/recipes", json(RECIPE, { cookie: staying.cookie }));
    await app.request("/login/code", json({ email: staying.email }, staying.ip));
    const recipesBefore = await (
      await app.request("/recipes", { headers: { cookie: staying.cookie } })
    ).json();
    const rowsBefore = await rowsNaming(staying.id, staying.email);
    const leaving = await signedIn();

    const response = await app.request("/login/account", {
      ...DELETE,
      headers: { cookie: leaving.cookie },
    });

    expect(response.status).toBe(204);
    expect(await rowsNaming(staying.id, staying.email)).toEqual(rowsBefore);
    const session = await app.request("/login/session", { headers: { cookie: staying.cookie } });
    expect(session.status).toBe(200);
    const recipes = await app.request("/recipes", { headers: { cookie: staying.cookie } });
    expect(await recipes.json()).toEqual(recipesBefore);
  });

  it("answers without a session as the other protected routes do, and deletes nothing", async () => {
    await signedIn();
    const countsBefore = await rowCounts();
    const protectedRoute = await app.request("/recipes");

    const response = await app.request("/login/account", DELETE);

    expect(response.status).toBe(401);
    expect(protectedRoute.status).toBe(401);
    expect(await response.json()).toEqual(await protectedRoute.json());
    expect(await rowCounts()).toEqual(countsBefore);
  });

  it("asks to sign in again when the session started more than a day ago, and deletes nothing", async () => {
    const leaving = await signedIn();
    await withClient((client) =>
      client.query(
        "update session set created_at = created_at - interval '2 days' where user_id = $1",
        [leaving.id],
      ),
    );
    const countsBefore = await rowCounts();

    const response = await app.request("/login/account", {
      ...DELETE,
      headers: { cookie: leaving.cookie },
    });

    expect(response.status).toBe(403);
    expect(await response.json()).toMatchObject({ detail: "Sign in again to delete the account." });
    expect(await rowCounts()).toEqual(countsBefore);
    const session = await app.request("/login/session", { headers: { cookie: leaving.cookie } });
    expect(session.status).toBe(200);
  });
});
