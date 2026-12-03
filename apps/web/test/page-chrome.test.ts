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
// bottom edge, under a fixed bar: an app screen reserves the bar's height in
// the page's scroll (WCAG 2.2, 2.4.11 Focus Not Obscured).
describe("scrollPaddingOf", () => {
  it.each(["recipes", "none", false] as const)(
    "reserves room at the bottom of an app screen whose navigation is %s",
    (navigation) => {
      expect(scrollPaddingOf({ navigation })).toBe("scroll-pb-36");
    },
  );

  it("reserves none on a page with no fixed bar", () => {
    expect(scrollPaddingOf(undefined)).toBeUndefined();
  });
});
