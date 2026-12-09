// Usage: pnpm -C apps/api browser-api
// The API for the web app's browser tests (apps/web/browser, started by
// apps/web/playwright.config.ts). Test code: src/worker.ts never imports it,
// so wrangler never bundles it, and nothing it adds reaches a deploy.
//
// It serves the real API code, createApp, on a PGlite database with the
// migrations applied, held in memory and gone with the process, at
// localhost:8787, the web app's API_URL. Sign-up is by invitation, as
// deployed, and codes go to a recording sender instead of an email. A control
// server, on 127.0.0.1:8790 and only here, lets a test invite an address,
// read its code, and sign in without the pages:
//   GET  /ready                   204 once the API and this server listen, 503 before
//   POST /invite   { email }      204
//   GET  /code?email=<address>    200 { code } for its last code, 404 {} for none
//   POST /sign-in  { email }      200 { cookies }: the session's Set-Cookie values
// It prints no code, no cookie and no address.
import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import { drizzle } from "drizzle-orm/node-postgres";
import { Client } from "pg";
import { createApp } from "../src/app.ts";
import { invite } from "../src/login/invited-address.repository.ts";
import { LOGIN_SETTINGS, recordingSender } from "../test/login-helpers.ts";
import { startTestPostgres } from "../test/postgres.ts";

const API_PORT = 8787;
const CONTROL_PORT = 8790;

const postgres = await startTestPostgres();
const codes = recordingSender();
const app = createApp(
  { APP_ENV: "development", ...LOGIN_SETTINGS, SIGN_UP: "invited" },
  { connectionString: () => postgres.connectionString },
  { codeSender: codes.sender, codesPerDay: 1000 },
);
const client = new Client({ connectionString: postgres.connectionString });
await client.connect();
const db = drizzle(client);

// A Node request as a fetch Request, its origin the host it was sent to, as
// Better Auth reads its base URL from it.
async function toRequest(request: IncomingMessage): Promise<Request> {
  const chunks: Buffer[] = [];
  for await (const chunk of request) chunks.push(chunk as Buffer);
  const headers = new Headers();
  for (const [name, value] of Object.entries(request.headers)) {
    if (Array.isArray(value)) for (const one of value) headers.append(name, one);
    else if (value !== undefined) headers.set(name, value);
  }
  const method = request.method ?? "GET";
  const init: RequestInit = { method, headers };
  if (method !== "GET" && method !== "HEAD") init.body = Buffer.concat(chunks);
  return new Request(new URL(request.url ?? "/", `http://${request.headers.host}`), init);
}

// A fetch Response back to Node, each Set-Cookie whole and in order: the web
// app relays them as they come.
async function send(response: ServerResponse, answer: Response) {
  const headers: Record<string, string | string[]> = {};
  answer.headers.forEach((value, name) => {
    if (name !== "set-cookie") headers[name] = value;
  });
  const cookies = answer.headers.getSetCookie();
  if (cookies.length > 0) headers["set-cookie"] = cookies;
  response.writeHead(answer.status, headers);
  response.end(Buffer.from(await answer.arrayBuffer()));
}

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });

// Each control sign-in asks from an address of its own, so the login's limit
// per IP, which the run doesn't turn off, isn't met by tests signing in.
let ip = 0;
const nextIp = () => {
  ip += 1;
  return `10.159.${Math.floor(ip / 250)}.${(ip % 250) + 1}`;
};

async function control(request: Request): Promise<Response> {
  const url = new URL(request.url);
  if (request.method === "GET" && url.pathname === "/ready")
    return new Response(null, { status: listening === required ? 204 : 503 });
  if (request.method === "POST" && url.pathname === "/invite") {
    const { email } = (await request.json()) as { email: string };
    await invite(db, email);
    return new Response(null, { status: 204 });
  }
  if (request.method === "GET" && url.pathname === "/code") {
    const code = codes.lastCodeFor(url.searchParams.get("email") ?? "");
    return code ? json(200, { code }) : json(404, {});
  }
  if (request.method === "POST" && url.pathname === "/sign-in") {
    const { email } = (await request.json()) as { email: string };
    await invite(db, email);
    const from = nextIp();
    const asked = await app.fetch(
      new Request(`http://localhost:${API_PORT}/login/code`, {
        method: "POST",
        headers: { "content-type": "application/json", "cf-connecting-ip": from },
        body: JSON.stringify({ email, language: "es" }),
      }),
    );
    if (!asked.ok) return json(502, { step: "code", status: asked.status });
    const signedIn = await app.fetch(
      new Request(`http://localhost:${API_PORT}/login/sign-in`, {
        method: "POST",
        headers: { "content-type": "application/json", "cf-connecting-ip": from },
        body: JSON.stringify({ email, code: codes.lastCodeFor(email), rememberMe: false }),
      }),
    );
    if (!signedIn.ok) return json(502, { step: "sign-in", status: signedIn.status });
    return json(200, { cookies: signedIn.headers.getSetCookie() });
  }
  return json(404, {});
}

function serve(handle: (request: Request) => Response | Promise<Response>) {
  return createServer((request, response) => {
    toRequest(request)
      .then(handle)
      .then((answer) => send(response, answer))
      .catch(() => {
        response.writeHead(500);
        response.end();
      });
  });
}

// localhost may resolve to either address, so the API listens on both; the
// control server only on 127.0.0.1, which the tests call by number. Where the
// machine has no IPv6, nothing resolves to ::1, so that one listener's
// address error is let go; any other error, a port in use above all, stops
// the run: the port is another session's or the owner's server.
const NO_ADDRESS = new Set(["EAFNOSUPPORT", "EADDRNOTAVAIL"]);
const listeners = [
  { handle: (request: Request) => app.fetch(request), port: API_PORT, host: "127.0.0.1" },
  { handle: (request: Request) => app.fetch(request), port: API_PORT, host: "::1", optional: true },
  { handle: control, port: CONTROL_PORT, host: "127.0.0.1" },
];
// The servers that must listen: the API on 127.0.0.1 and the control server.
const required = listeners.filter((listener) => !listener.optional).length;
let listening = 0;
const servers = listeners.map(({ handle, port, host, optional }) => {
  const server = serve(handle);
  server.on("listening", () => {
    if (optional) return;
    listening += 1;
    if (listening === required) {
      console.log(
        `browser-api: the API on localhost:${API_PORT}, its control on 127.0.0.1:${CONTROL_PORT}`,
      );
    }
  });
  server.on("error", (error: NodeJS.ErrnoException) => {
    if (optional && error.code !== undefined && NO_ADDRESS.has(error.code)) {
      console.log(`browser-api: no ${host} here, so the API listens on 127.0.0.1 only`);
      return;
    }
    console.error(`browser-api: ${error.message}`);
    process.exit(1);
  });
  return server.listen(port, host);
});

const stop = async () => {
  for (const server of servers) server.close();
  await client.end();
  await postgres.stop();
  process.exit(0);
};
process.on("SIGINT", stop);
process.on("SIGTERM", stop);
