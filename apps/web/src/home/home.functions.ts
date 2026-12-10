import { createApiClient } from "@paste-and-taste/api-client";
import { createServerFn } from "@tanstack/react-start";
import { appendResponseHeader, getRequestHeader } from "@tanstack/react-start/server";
import { withConfig } from "../config/config.middleware.ts";
import { readHealth } from "../health/read-health.ts";
import { relayHeaders } from "../session/relay.ts";
import { readSignedInUser } from "../session/signed-in-user.ts";
import { homePage } from "./home.ts";

// The home's data, from homePage: the building page needs none, so it reads
// no health and no session. The wake still runs on every page load, the
// building page's included (src/wake/wake.ts).
export const getHomePage = createServerFn({ method: "GET" })
  .middleware([withConfig])
  .handler(async ({ context }) => {
    const { baseUrl, fetch } = context.config.api;
    const client = createApiClient(fetch ? { baseUrl, fetch } : { baseUrl });
    const page = await homePage({
      environment: context.config.environment,
      readUser: () =>
        readSignedInUser({
          client,
          // Start types the names it knows; these two are ordinary headers.
          headers: relayHeaders((name) => getRequestHeader(name as "cookie")),
          appendSetCookie: (cookie) => appendResponseHeader("set-cookie", cookie),
        }),
      readHealth: () => readHealth(client),
    });
    return { ...page, origin: context.origin };
  });
