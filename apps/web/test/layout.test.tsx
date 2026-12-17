import { renderToString } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { messagesFor } from "../src/i18n/i18n.ts";
import { Layout } from "../src/layout/layout.tsx";
import type { AppScreen } from "../src/layout/page-chrome.ts";

// Text as renderToString writes it: "Paste & Taste" becomes "Paste &amp; Taste".
const escaped = (text: string) => text.replaceAll("&", "&amp;");

describe("Layout", () => {
  it("links a page under /en to the same page in Spanish", () => {
    const html = renderToString(
      <Layout lang="en" path="/en/recipes/42">
        <h1>Page</h1>
      </Layout>,
    );

    // /i: React writes the JSX spelling, hrefLang; HTML attribute names ignore case.
    expect(html).toMatch(/href="\/es\/recipes\/42" hreflang="es" lang="es"/i);
    expect(html).toContain(`>${messagesFor("en").otherLanguage}</a>`);
  });

  it("links a page under /es to the same page in English", () => {
    const html = renderToString(
      <Layout lang="es" path="/es/recipes/42">
        <h1>Página</h1>
      </Layout>,
    );

    expect(html).toMatch(/href="\/en\/recipes\/42" hreflang="en" lang="en"/i);
    expect(html).toContain(`>${messagesFor("es").otherLanguage}</a>`);
  });

  it.each(["en", "es"] as const)(
    "in %s, has the landmarks, the app's name home and the page",
    (lang) => {
      const messages = messagesFor(lang);
      const html = renderToString(
        <Layout lang={lang} path={`/${lang}`}>
          <h1>The page</h1>
        </Layout>,
      );

      expect(html).toMatch(
        new RegExp(`<header[^>]*>.*href="/${lang}"[^>]*>${escaped(messages.appName)}</a>`),
      );
      expect(html).toMatch(/<main[^>]*><h1>The page<\/h1><\/main>/);
      // No footer: until it has something to hold, such as the legal links at
      // launch, it would only repeat the header's name.
      expect(html).not.toContain("<footer");
    },
  );
});

describe("the avatar", () => {
  it.each(["en", "es"] as const)(
    "in %s, with an account, is the initial, linking to the account page",
    (lang) => {
      const html = renderToString(
        <Layout lang={lang} path={`/${lang}/recipes`} account={{ initial: "C" }}>
          <h1>Page</h1>
        </Layout>,
      );

      expect(html).toMatch(
        new RegExp(
          `<a href="/${lang}/account" aria-label="${escaped(messagesFor(lang).accountHeading)}"[^>]*>C</a>`,
        ),
      );
    },
  );

  it("isn't there without an account", () => {
    const html = renderToString(
      <Layout lang="en" path="/en/privacy">
        <h1>Page</h1>
      </Layout>,
    );

    expect(html).not.toContain('href="/en/account"');
  });
});

// A signed-in app screen: the recipes and the account. Every other page,
// the sign-in included, keeps the header.
describe.each(["en", "es"] as const)("a signed-in app screen in %s", (lang) => {
  const messages = messagesFor(lang);
  const render = (navigation: "recipes" | "none" | false, account = true) =>
    renderToString(
      <Layout
        lang={lang}
        path={`/${lang}/recipes`}
        {...(account ? { account: { initial: "C" } } : {})}
        app={{ navigation }}
      >
        <h1>Page</h1>
      </Layout>,
    );
  const nav = (html: string) => /<nav[^>]*>(.*?)<\/nav>/.exec(html)?.[1];

  it("has no header bar, no app name and no language link, and keeps the avatar", () => {
    const html = render("recipes");

    expect(html).not.toContain("<header");
    expect(html).not.toContain(`>${escaped(messages.appName)}</a>`);
    expect(html).not.toContain(`hreflang=`);
    expect(html).toMatch(new RegExp(`<a href="/${lang}/account" aria-label="[^"]*"[^>]*>C</a>`));
  });

  it("has the bottom navigation, with Mis recetas current on the list", () => {
    const links = [...(nav(render("recipes")) ?? "").matchAll(/<a [^>]*>/g)].map(([tag]) => tag);

    expect(links).toHaveLength(2);
    expect(links[0]).toMatch(new RegExp(`href="/${lang}/recipes"`));
    expect(links[0]).toContain('aria-current="page"');
    expect(links[1]).toMatch(new RegExp(`href="/${lang}/recipes/new"`));
    expect(links[1]).not.toContain("aria-current");
    expect(nav(render("recipes"))).toContain(escaped(messages.navigationRecipes));
    expect(nav(render("recipes"))).toContain(escaped(messages.navigationAdd));
  });

  it("marks nothing current where it is none of its places", () => {
    expect(nav(render("none"))).not.toContain("aria-current");
  });

  // A pill over the bottom of the page (DESIGN.md, section 5): capped at the
  // page's column and centred, so a wide screen gets the column's width and a
  // phone the screen less 16 px and its insets at each side. The full-width
  // layer lets taps through to the page; the pill takes them back, or the
  // navigation would answer no tap.
  it("floats the bottom navigation as a pill over the page", () => {
    const html = render("recipes");
    const navTag = /<nav[^>]*>/.exec(html)?.[0] ?? "";
    const classes = (tag: string) => /class="([^"]*)"/.exec(tag)?.[1]?.split(" ") ?? [];

    expect(html).toMatch(
      /<div class="(?=[^"]*\bpointer-events-none\b)(?=[^"]*\bfixed\b)(?=[^"]*\binset-x-0\b)(?=[^"]*\bbottom-float\b)[^"]*"><div class="(?=[^"]*\bmax-w-3xl\b)(?=[^"]*\bpx-page\b)[^"]*"><nav/,
    );
    expect(classes(navTag)).toEqual(
      expect.arrayContaining([
        "pointer-events-auto",
        "h-bar",
        "rounded-control",
        "bg-surface-raised",
        "shadow-float",
      ]),
    );
    expect(classes(navTag).filter((name) => name.startsWith("border"))).toEqual([]);
  });

  it("gives each place its share of the bar", () => {
    const items = [...(nav(render("recipes")) ?? "").matchAll(/<li[^>]*>/g)].map(([tag]) => tag);

    expect(items).toHaveLength(2);
    for (const item of items) expect(item).toMatch(/class="[^"]*\bflex-1\b/);
  });

  // The form and the delete page: their own bar, or a question.
  it("has no bottom navigation and no avatar on the form or the delete page", () => {
    const html = render(false, false);

    expect(html).not.toContain("<nav");
    expect(html).not.toContain(`href="/${lang}/account"`);
  });
});

// A cooking screen: no avatar whatever its loader gives, no bottom navigation,
// and a <main> its screen fills to the bottom, which carries the safe area.
describe("a cooking screen", () => {
  const html = renderToString(
    <Layout
      lang="es"
      path="/es/recipes/r1/cook"
      account={{ initial: "C" }}
      app={{ navigation: false, cooking: true }}
    >
      <h1>Página</h1>
    </Layout>,
  );

  it("has no avatar and no bottom navigation", () => {
    expect(html).not.toContain('href="/es/account"');
    expect(html).not.toContain(">C</a>");
    expect(html).not.toContain("<nav");
  });

  it("lets its screen fill the column", () => {
    const main = /<main class="([^"]*)"/.exec(html)?.[1]?.split(" ") ?? [];
    expect(main).toEqual(expect.arrayContaining(["flex", "flex-col"]));
    expect(main).not.toContain("pb-8");
  });
});

it("a page that isn't an app screen has no bottom navigation", () => {
  const html = renderToString(
    <Layout lang="es" path="/es/sign-in" account={{ initial: "C" }}>
      <h1>Página</h1>
    </Layout>,
  );

  expect(html).toContain("<header");
  expect(html).toMatch(/hreflang="en"/i);
  expect(html).toContain('href="/es/account"');
  expect(html).not.toContain("<nav");
});

// The last thing on a page scrolls clear of its floating bar; a page with no
// bar keeps only its own margin.
describe("the room under the page", () => {
  const mainOf = (app: AppScreen) =>
    /<main class="([^"]*)"/
      .exec(
        renderToString(
          <Layout lang="es" path="/es/recipes" app={app}>
            <h1>Página</h1>
          </Layout>,
        ),
      )?.[1]
      ?.split(" ") ?? [];

  it.each([
    ["the bottom navigation", { navigation: "recipes" } as const],
    ["the form's save bar", { navigation: false, saveBar: true } as const],
  ])("is the bar's on a screen with %s", (_, app) => {
    expect(mainOf(app)).toContain("pb-under-bar");
  });

  it("is a margin on a screen with no bar, the delete page", () => {
    const classes = mainOf({ navigation: false });

    expect(classes).toContain("pb-8");
    expect(classes).not.toContain("pb-under-bar");
  });
});

// With viewport-fit=cover a phone on its side lays the page out under its
// notch: the page's 16 px at each side take the insets too (px-page).
describe("the page's side padding", () => {
  it.each([
    ["an app screen", { navigation: "recipes" as const }],
    ["any other page", undefined],
  ])("on %s keeps clear of a notch at the side", (_, app) => {
    const html = renderToString(
      <Layout lang="es" path="/es/recipes" {...(app ? { app } : {})}>
        <h1>Página</h1>
      </Layout>,
    );

    expect(html).toMatch(/<main class="[^"]*\bpx-page\b/);
    expect(/<main class="([^"]*)"/.exec(html)?.[1]).not.toMatch(/\bpx-4\b/);
  });
});
