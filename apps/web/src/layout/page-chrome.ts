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

// The room an app screen keeps clear at the bottom of the page's scroll, so a
// field that takes the focus by keyboard is never left under the fixed bottom
// navigation or the form's save bar (WCAG 2.2, 2.4.11 Focus Not Obscured):
// the browser scrolls a focused field only to the window's bottom edge,
// which the bar covers. One size, as tall as the taller bar, the form's.
export function scrollPaddingOf(app: AppScreen | undefined): string | undefined {
  return app ? "scroll-pb-36" : undefined;
}
