import { renderToString } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { messagesFor } from "../src/i18n/i18n.ts";
import { Layout } from "../src/layout/layout.tsx";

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

  // The form and the delete page: their own bar, or a question.
  it("has no bottom navigation and no avatar on the form or the delete page", () => {
    const html = render(false, false);

    expect(html).not.toContain("<nav");
    expect(html).not.toContain(`href="/${lang}/account"`);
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
