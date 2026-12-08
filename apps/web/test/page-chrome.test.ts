import { describe, expect, it } from "vitest";
import { chromeOf, scrollPaddingOf } from "../src/layout/page-chrome.ts";

// The root reads the deepest page's loader data: `account` for the avatar,
// and `app` for a signed-in app screen and its bottom navigation.
describe("chromeOf", () => {
  it("takes the deepest match's account and app", () => {
    expect(
      chromeOf([
        { loaderData: undefined },
        { loaderData: { account: { initial: "A" }, app: { navigation: "none" } } },
        { loaderData: { account: { initial: "C" }, app: { navigation: "recipes" }, state: {} } },
      ]),
    ).toEqual({ account: { initial: "C" }, app: { navigation: "recipes" } });
  });

  it("gives an app screen with no avatar, as the form has", () => {
    expect(chromeOf([{ loaderData: { app: { navigation: false } } }])).toEqual({
      app: { navigation: false },
    });
  });

  it("reads the form's save bar", () => {
    expect(chromeOf([{ loaderData: { app: { navigation: false, saveBar: true } } }])).toEqual({
      app: { navigation: false, saveBar: true },
    });
    expect(chromeOf([{ loaderData: { app: { navigation: false, saveBar: "yes" } } }])).toEqual({
      app: { navigation: false },
    });
  });

  it.each([
    [[]],
    [[{ loaderData: undefined }]],
    [[{ loaderData: { state: {} } }]],
    [[{ loaderData: { account: undefined } }]],
    [[{ loaderData: { account: { initial: 3 } } }]],
    [[{ loaderData: { app: { navigation: "other" } } }]],
  ])("is nothing when no page gives either: %j", (matches) => {
    expect(chromeOf(matches)).toEqual({});
  });
});

// A field that takes the focus by keyboard is scrolled only to the window's
// bottom edge, under a floating bar: a screen with one reserves the bar, its
// gap and the safe area in the page's scroll (WCAG 2.2, 2.4.11 Focus Not
// Obscured).
describe("scrollPaddingOf", () => {
  it.each([
    ["the bottom navigation, Mis recetas current", { navigation: "recipes" }],
    ["the bottom navigation, nothing current", { navigation: "none" }],
    ["the form's save bar", { navigation: false, saveBar: true }],
  ] as const)("reserves room at the bottom of a screen with %s", (_, app) => {
    expect(scrollPaddingOf(app)).toBe("scroll-pb-under-bar");
  });

  it.each([
    ["an app screen with no bar, the delete page", { navigation: false } as const],
    ["a page that isn't an app screen", undefined],
  ])("reserves none on %s", (_, app) => {
    expect(scrollPaddingOf(app)).toBeUndefined();
  });
});
