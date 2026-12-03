import type { Avatar } from "../session/signed-in-user.ts";

// What the deepest page's loader data asks of the layout. `account` is the
// avatar's initial. `app` marks a signed-in app screen, the recipes and the
// account: no header bar, and the bottom navigation with "Mis recetas"
// current, nothing current, or none at all (the form, the delete page). A
// page with neither keeps the header: the sign-in, the privacy page, the home.
export type AppScreen = { navigation: "recipes" | "none" | false };
export type PageChrome = { account?: Avatar; app?: AppScreen };

const NAVIGATION = ["recipes", "none", false] as const;

// The root reads it here, since the layout wraps every page and holds no data
// of its own.
export function chromeOf(matches: readonly { loaderData?: unknown }[]): PageChrome {
  for (const { loaderData } of [...matches].reverse()) {
    if (typeof loaderData !== "object" || loaderData === null) continue;
    if (!("account" in loaderData) && !("app" in loaderData)) continue;
    const chrome: PageChrome = {};
    const account = "account" in loaderData ? loaderData.account : undefined;
    if (
      typeof account === "object" &&
      account !== null &&
      "initial" in account &&
      typeof account.initial === "string"
    ) {
      chrome.account = { initial: account.initial };
    }
    const app = "app" in loaderData ? loaderData.app : undefined;
    if (typeof app === "object" && app !== null && "navigation" in app) {
      const navigation = NAVIGATION.find((known) => known === app.navigation);
      if (navigation !== undefined) chrome.app = { navigation };
    }
    return chrome;
  }
  return {};
}
