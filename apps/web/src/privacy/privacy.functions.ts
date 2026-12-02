import { createServerFn } from "@tanstack/react-start";
import { withConfig } from "../config/config.middleware.ts";

// The page's only data is the origin, for its hreflang links. It reads no
// cookie and calls no API, so the page is the same for anyone, in every
// environment.
export const getPrivacyPage = createServerFn({ method: "GET" })
  .middleware([withConfig])
  .handler(async ({ context }) => ({ origin: context.origin }));
