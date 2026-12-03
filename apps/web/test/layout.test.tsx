import { renderToString } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { messagesFor } from "../src/i18n/i18n.ts";
import { avatarOf } from "../src/layout/avatar.ts";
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

// The root finds the avatar in the deepest page's loader data.
describe("avatarOf", () => {
  it("takes the deepest match's account", () => {
    expect(
      avatarOf([
        { loaderData: undefined },
        { loaderData: { account: { initial: "A" } } },
        { loaderData: { account: { initial: "C" }, state: {} } },
      ]),
    ).toEqual({ initial: "C" });
  });

  it.each([
    [[]],
    [[{ loaderData: undefined }]],
    [[{ loaderData: { state: {} } }]],
    [[{ loaderData: { account: undefined } }]],
    [[{ loaderData: { account: { initial: 3 } } }]],
  ])("is nothing when no page gives one: %j", (matches) => {
    expect(avatarOf(matches)).toBeUndefined();
  });
});
