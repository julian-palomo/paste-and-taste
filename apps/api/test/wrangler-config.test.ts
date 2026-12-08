import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { unstable_readConfig } from "wrangler";

// The configuration each environment deploys with, as wrangler resolves it
// from wrangler.jsonc with what the environment inherits. It reads the file
// only: no network and no Cloudflare account.
const CONFIG = new URL("../wrangler.jsonc", import.meta.url).pathname;
const WEB_CONFIG = new URL("../../web/wrangler.jsonc", import.meta.url).pathname;

function configOf(env?: "preview" | "production") {
  return unstable_readConfig({ config: CONFIG, env });
}

// Wrangler warns that vars aren't inherited, which is on purpose here.
beforeAll(() => {
  vi.spyOn(console, "warn").mockImplementation(() => {});
});

afterAll(() => {
  vi.restoreAllMocks();
});

describe("where the Worker answers", () => {
  it.each([
    ["preview", "api.preview.pasteandtaste.app"],
    ["production", "api.pasteandtaste.app"],
  ] as const)("in %s, only on %s", (env, hostname) => {
    const config = configOf(env);

    expect(config.routes).toEqual([{ pattern: hostname, custom_domain: true }]);
    expect(config.workers_dev).toBe(false);
    expect(config.preview_urls).toBe(false);
  });

  it("has no route in local development, the top level", () => {
    expect(configOf().routes).toBeUndefined();
  });
});

describe("where a passkey belongs", () => {
  // The browser runs the ceremony on the web app's page, so the passkey
  // belongs to the web's host in that environment, not to the API's.
  it("in preview, to the web app's preview host, over https", () => {
    const web = unstable_readConfig({ config: WEB_CONFIG, env: "preview" });
    const [route] = web.routes ?? [];
    const host = typeof route === "object" && "pattern" in route ? route.pattern : undefined;

    expect(host).toBe("preview.pasteandtaste.app");
    expect(configOf("preview").vars).toMatchObject({
      PASSKEY_RP_ID: host,
      PASSKEY_ORIGIN: `https://${host}`,
    });
  });

  it("nowhere in production, where the login doesn't run", () => {
    const { vars } = configOf("production");

    expect(vars).not.toHaveProperty("PASSKEY_RP_ID");
    expect(vars).not.toHaveProperty("PASSKEY_ORIGIN");
  });
});

// The alert on failed sign-in emails goes out through Cloudflare's send_email
// binding (docs/adr/2026-12-08-alerts-on-failed-sign-in-emails.md). The
// owner's address is a secret, ALERT_EMAIL_TO, so the binding names none.
describe("the alert's email binding", () => {
  it("is ALERT_EMAIL in preview, with no address in it", () => {
    const bindings = configOf("preview").send_email;

    expect(bindings.map((binding: { name: string }) => binding.name)).toEqual(["ALERT_EMAIL"]);
    expect(JSON.stringify(bindings)).not.toMatch(/destination|@/);
  });

  // Production's login doesn't run yet: it gets the binding the day it opens.
  it("isn't in production, where the login doesn't run", () => {
    expect(configOf("production").send_email).toEqual([]);
  });
});
