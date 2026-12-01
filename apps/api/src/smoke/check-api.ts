// Checks a running API from outside: /health, /wake and one unknown route
// must answer as specified. /wake proves the API reaches its database. Given
// the environment, /login/session with no cookie must answer 401 where the
// login runs and 404 where it doesn't, so a deploy that turned it on or off by
// mistake fails.
// scripts/smoke.ts runs this file with Node directly, which strips the types:
// like every file in apps/api, its relative imports carry `.ts` and it uses
// only erasable syntax (erasableSyntaxOnly checks that).

import { loginRunsIn } from "../login/login-environments.ts";

type Fetch = (url: string) => Promise<Response>;

const UNKNOWN_ROUTE = "/smoke-check/no-such-route";
const LOGIN_SESSION = "/login/session";
const ENVIRONMENTS = ["development", "preview", "production"] as const;
type Environment = (typeof ENVIRONMENTS)[number];

// Returns what is wrong, one line per route; an empty list means all passed.
// With an expected environment, /health must also name that one and
// /login/session is asked; without, any of the three passes and it isn't.
export async function checkApi(
  baseUrl: string,
  fetchFn: Fetch,
  expectedEnvironment?: string,
): Promise<string[]> {
  const base = baseUrl.replace(/\/+$/, "");
  const failures: string[] = [];

  const health = await fetchFn(`${base}/health`);
  const healthBody = await readBody(health);
  if (health.status !== 200 || !isHealthy(healthBody)) {
    failures.push(
      `/health answered ${health.status} ${JSON.stringify(healthBody)}; ` +
        `expected 200 {"status":"ok","environment":"<APP_ENV>"}`,
    );
  } else if (expectedEnvironment !== undefined) {
    const { environment } = healthBody as { environment: string };
    if (environment !== expectedEnvironment) {
      failures.push(
        `/health answered environment ${JSON.stringify(environment)}; ` +
          `expected ${JSON.stringify(expectedEnvironment)}`,
      );
    }
  }

  const wake = await fetchFn(`${base}/wake`);
  const wakeBody = await readBody(wake);
  if (wake.status !== 200 || !isAwake(wakeBody)) {
    failures.push(
      `/wake answered ${wake.status} ${JSON.stringify(wakeBody)}; expected 200 {"status":"awake"}`,
    );
  }

  const unknown = await fetchFn(`${base}${UNKNOWN_ROUTE}`);
  const contentType = unknown.headers.get("content-type") ?? "";
  const unknownBody = await readBody(unknown);
  if (
    unknown.status !== 404 ||
    !contentType.startsWith("application/problem+json") ||
    !isProblem(unknownBody, 404)
  ) {
    failures.push(
      `unknown route ${UNKNOWN_ROUTE} answered ${unknown.status} ${contentType} ` +
        `${JSON.stringify(unknownBody)}; expected 404 application/problem+json ` +
        "with type, title, status and detail",
    );
  }

  if (isEnvironment(expectedEnvironment)) {
    const runs = loginRunsIn(expectedEnvironment);
    const expected = runs ? 401 : 404;
    const session = await fetchFn(`${base}${LOGIN_SESSION}`);
    const sessionType = session.headers.get("content-type") ?? "";
    const sessionBody = await readBody(session);
    if (
      session.status !== expected ||
      !sessionType.startsWith("application/problem+json") ||
      !isProblem(sessionBody, expected)
    ) {
      failures.push(
        `${LOGIN_SESSION} with no cookie answered ${session.status} ${sessionType} ` +
          `${JSON.stringify(sessionBody)}; expected ${expected} application/problem+json, ` +
          `since the login ${runs ? "runs" : "doesn't run"} in ${expectedEnvironment}`,
      );
    }
  }

  return failures;
}

function isEnvironment(value: unknown): value is Environment {
  return ENVIRONMENTS.some((environment) => environment === value);
}

async function readBody(response: Response): Promise<unknown> {
  const text = await response.text();
  try {
    return JSON.parse(text);
  } catch {
    return text;
  }
}

function isHealthy(body: unknown): boolean {
  if (typeof body !== "object" || body === null) return false;
  const { status, environment } = body as Record<string, unknown>;
  return status === "ok" && isEnvironment(environment) && Object.keys(body).length === 2;
}

function isAwake(body: unknown): boolean {
  if (typeof body !== "object" || body === null) return false;
  return (body as Record<string, unknown>).status === "awake" && Object.keys(body).length === 1;
}

function isProblem(body: unknown, status: number): boolean {
  if (typeof body !== "object" || body === null) return false;
  const problem = body as Record<string, unknown>;
  return (
    typeof problem.type === "string" &&
    typeof problem.title === "string" &&
    problem.status === status &&
    typeof problem.detail === "string"
  );
}
