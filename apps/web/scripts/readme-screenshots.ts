// Usage: pnpm -C apps/web readme-screenshots
// Takes the README's screenshots again (docs/screenshots/), with made-up data
// only. It builds the web app and serves it with `vite preview`, starts the
// browser tests' API (apps/api/scripts/browser-api.ts, an in-memory database),
// signs a made-up address in through that API's control server, adds made-up
// recipes, and captures each screen in a fresh phone-sized context.
//
// It starts nothing when one of its ports is in use: that server is another
// session's or the owner's, never one to reuse or stop. It stops every server
// it started, in a finally, whatever failed.
import { type ChildProcess, spawn } from "node:child_process";
import { mkdir } from "node:fs/promises";
import { createServer } from "node:net";
import { setTimeout as sleep } from "node:timers/promises";
import { fileURLToPath } from "node:url";
import { createApiClient } from "@paste-and-taste/api-client";
import { type Browser, chromium, type Page } from "@playwright/test";
import { README_ADDRESS, README_RECIPES } from "./readme-screenshots/recipes.ts";
import {
  cookiesFromSetCookie,
  isAllowedRequest,
  SCREENS,
  SCREENSHOT_PORTS,
} from "./readme-screenshots/screens.ts";

const WEB_DIR = fileURLToPath(new URL("..", import.meta.url));
const OUT_DIR = fileURLToPath(new URL("../../../docs/screenshots/", import.meta.url));
const API = `http://localhost:${SCREENSHOT_PORTS.api}`;
const CONTROL = `http://127.0.0.1:${SCREENSHOT_PORTS.control}`;
const WEB = `http://localhost:${SCREENSHOT_PORTS.web}`;
const SERVER_WAIT_MS = 60_000;
const STOP_WAIT_MS = 10_000;
const FAMILIES = ["Outfit", "Nunito Sans"];

class Stop extends Error {}

// Free when nothing listens on it, on IPv4 or IPv6. A machine with no ::1
// answers that address with an error that isn't "in use": that counts as free.
async function isFree(port: number, host: string): Promise<boolean> {
  return new Promise((resolve) => {
    const server = createServer();
    server.once("error", (error: NodeJS.ErrnoException) =>
      resolve(error.code !== "EADDRINUSE" && error.code !== "EACCES"),
    );
    server.once("listening", () => server.close(() => resolve(true)));
    server.listen(port, host);
  });
}

async function takenPorts(): Promise<number[]> {
  const taken: number[] = [];
  for (const port of Object.values(SCREENSHOT_PORTS)) {
    const free = (await isFree(port, "127.0.0.1")) && (await isFree(port, "::1"));
    if (!free) taken.push(port);
  }
  return taken;
}

const exited = (child: ChildProcess) => child.exitCode !== null || child.signalCode !== null;

function run(command: string, args: string[]): Promise<number> {
  return new Promise((resolve) => {
    const child = spawn(command, args, { cwd: WEB_DIR, stdio: "inherit" });
    child.once("exit", (code) => resolve(code ?? 1));
  });
}

// A server in a process group of its own, so stopping the group stops what it
// started too (pnpm, then vite, then the Workers runtime).
function start(command: string, args: string[]): ChildProcess {
  return spawn(command, args, { cwd: WEB_DIR, stdio: "inherit", detached: true });
}

async function waitFor(name: string, url: string, child: ChildProcess): Promise<void> {
  const deadline = Date.now() + SERVER_WAIT_MS;
  while (Date.now() < deadline) {
    if (exited(child)) throw new Stop(`${name} stopped before it was ready.`);
    try {
      const answer = await fetch(url);
      if (answer.ok || answer.status === 204) return;
    } catch {
      // Not listening yet.
    }
    await sleep(500);
  }
  throw new Stop(`${name} wasn't ready after ${SERVER_WAIT_MS / 1000} s (${url}).`);
}

async function stopGroup(child: ChildProcess): Promise<void> {
  if (child.pid === undefined || exited(child)) return;
  const gone = new Promise<void>((resolve) => child.once("exit", () => resolve()));
  const signal = (name: NodeJS.Signals) => {
    try {
      process.kill(-(child.pid as number), name);
    } catch {
      // The group is already gone.
    }
  };
  signal("SIGTERM");
  const timedOut = await Promise.race([gone.then(() => false), sleep(STOP_WAIT_MS, true)]);
  if (timedOut) {
    signal("SIGKILL");
    await gone;
  }
}

async function signIn(): Promise<string[]> {
  const answer = await fetch(`${CONTROL}/sign-in`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ email: README_ADDRESS }),
  });
  if (answer.status !== 200) throw new Stop(`The harness's sign-in answered ${answer.status}.`);
  return ((await answer.json()) as { cookies: string[] }).cookies;
}

// Each recipe through the API's own POST /recipes, with the session. Returns
// the first one's id: its page and form are captured.
async function seed(cookies: string[]): Promise<string> {
  const cookie = cookiesFromSetCookie(cookies, API)
    .map(({ name, value }) => `${name}=${value}`)
    .join("; ");
  const client = createApiClient({ baseUrl: API });
  const ids: string[] = [];
  for (const recipe of README_RECIPES) {
    const created = await client.post("/recipes", {
      body: { ...recipe, language: "es", source: null },
      headers: { cookie },
    });
    ids.push(created.id);
  }
  const [first] = ids;
  if (first === undefined) throw new Stop("No recipe was made.");
  return first;
}

// Once React has taken the page over: its nodes then carry React's own key,
// as apps/web/browser/fixtures.ts's `hydrated` reads it.
const hydrated = (page: Page) =>
  page.waitForFunction(() => {
    const main = document.querySelector("main");
    return main !== null && Object.keys(main).some((key) => key.startsWith("__reactFiber$"));
  });

async function capture(browser: Browser, cookies: string[], recipe: string): Promise<void> {
  await mkdir(OUT_DIR, { recursive: true });
  for (const screen of SCREENS) {
    const context = await browser.newContext({
      viewport: { width: 390, height: 844 },
      deviceScaleFactor: 2,
      isMobile: true,
      hasTouch: true,
      locale: "es-ES",
      reducedMotion: "reduce",
      colorScheme: "light",
    });
    try {
      if (screen.signedIn) await context.addCookies(cookiesFromSetCookie(cookies, WEB));
      const page = await context.newPage();
      const outside: string[] = [];
      page.on("request", (request) => {
        if (!isAllowedRequest(request.url())) outside.push(request.url());
      });
      const url = `${WEB}${screen.path({ recipe })}`;
      // Twice: the second load finds the typefaces in the warm cache, which
      // `font-display: optional` needs to use them on that load.
      await page.goto(url, { waitUntil: "networkidle" });
      const answer = await page.reload({ waitUntil: "networkidle" });
      if (answer?.status() !== 200) throw new Stop(`${url} answered ${answer?.status()}.`);
      await hydrated(page);
      const missing = await page.evaluate(async (families) => {
        await document.fonts.ready;
        return families.filter((family) => !document.fonts.check(`16px "${family}"`));
      }, FAMILIES);
      if (missing.length > 0) throw new Stop(`${url} has no ${missing.join(" or ")} typeface.`);
      const [first] = outside;
      if (first !== undefined) throw new Stop(`${url} asked for ${first}, outside this machine.`);
      await page.screenshot({ path: `${OUT_DIR}${screen.file}` });
      console.log(`readme-screenshots: docs/screenshots/${screen.file}`);
    } finally {
      await context.close();
    }
  }
}

async function main(): Promise<void> {
  const taken = await takenPorts();
  if (taken.length > 0) {
    throw new Stop(
      `Port ${taken.join(", ")} is in use: another session or the owner is using it. Nothing was started.`,
    );
  }
  const servers: ChildProcess[] = [];
  let browser: Browser | undefined;
  try {
    if ((await run("pnpm", ["build"])) !== 0) throw new Stop("The web app's build failed.");
    const api = start("node", ["../api/scripts/browser-api.ts"]);
    servers.push(api);
    const web = start("pnpm", [
      "exec",
      "vite",
      "preview",
      "--port",
      String(SCREENSHOT_PORTS.web),
      "--strictPort",
    ]);
    servers.push(web);
    await waitFor("The API's harness", `${CONTROL}/ready`, api);
    await waitFor("vite preview", `${WEB}/es/sign-in`, web);
    const cookies = await signIn();
    const recipe = await seed(cookies);
    browser = await chromium.launch();
    await capture(browser, cookies, recipe);
  } finally {
    await browser?.close();
    for (const server of servers) await stopGroup(server);
  }
  const left = await takenPorts();
  if (left.length > 0) throw new Stop(`Port ${left.join(", ")} is still in use after the run.`);
}

try {
  await main();
} catch (error) {
  console.error(`readme-screenshots: ${error instanceof Error ? error.message : String(error)}`);
  process.exitCode = 1;
}
