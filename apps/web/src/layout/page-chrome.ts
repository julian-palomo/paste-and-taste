import type { Avatar } from "../session/signed-in-user.ts";

// What the deepest page's loader data asks of the layout. `account` is the
// avatar's initial. `app` marks a signed-in app screen, the recipes and the
// account: no header bar, and the bottom navigation with "Mis recetas"
// current, nothing current, or none at all (the form, the delete page);
// `saveBar` marks the form, whose own bar floats where the navigation would;
// `cooking` marks a cooking screen: no avatar, dark in both modes, and filled
// to the bottom by its own screen. A page with neither keeps the header: the
// sign-in, the privacy page, the home.
export type AppScreen = {
  navigation: "recipes" | "none" | false;
  saveBar?: true;
  cooking?: true;
};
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
      if (navigation !== undefined) {
        chrome.app = { navigation };
        if ("saveBar" in app && app.saveBar === true) chrome.app.saveBar = true;
        if ("cooking" in app && app.cooking === true) chrome.app.cooking = true;
      }
    }
    return chrome;
  }
  return {};
}

// Whether a screen has a bar floating at its bottom: the navigation or the
// form's save bar.
export function hasBar(app: AppScreen): boolean {
  return app.navigation !== false || app.saveBar === true;
}

// The room a screen with a bar keeps clear at the bottom of the page's
// scroll, so a field that takes the focus by keyboard is never left under the
// floating bottom navigation or the form's save bar (WCAG 2.2, 2.4.11 Focus
// Not Obscured): the browser scrolls a focused field only to the window's
// bottom edge, which the bar covers. Both bars are the same height. A screen
// with no bar, such as the delete page, needs none.
export function scrollPaddingOf(app: AppScreen | undefined): string | undefined {
  return app && hasBar(app) ? "scroll-pb-under-bar" : undefined;
}

// The scheme a screen asks for on <html>, whatever the device's mode: dark on
// a cooking screen (tokens.css, :root[data-scheme="dark"]), and none
// elsewhere, which follows the device.
export function schemeOf(app: AppScreen | undefined): "dark" | undefined {
  return app?.cooking ? "dark" : undefined;
}
