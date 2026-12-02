import { renderToString } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { messagesFor } from "../src/i18n/i18n.ts";
import { PrivacyView } from "../src/privacy/privacy-view.tsx";

// Text as renderToString writes it.
const escaped = (text: string) =>
  text.replaceAll("&", "&amp;").replaceAll("'", "&#x27;").replaceAll('"', "&quot;");

// The view takes only its texts: no session, no cookie and no API, so it
// renders the same for anyone, signed in or not.
describe.each([
  ["en", "Julian Palomo"],
  ["es", "Julián Palomo"],
] as const)("the privacy page in %s", (lang, responsible) => {
  const m = messagesFor(lang);
  const html = renderToString(<PrivacyView messages={m} />);

  it("has its one heading", () => {
    expect(html).toContain(`<h1>${m.privacyHeading}</h1>`);
    expect(html.match(/<h1/g)).toHaveLength(1);
  });

  it("has a section for each thing it must say", () => {
    for (const heading of [
      m.privacyWhoHeading,
      m.privacyKeptHeading,
      m.privacyCookiesHeading,
      m.privacyProcessorsHeading,
      m.privacyBasesHeading,
      m.privacyRightsHeading,
    ]) {
      expect(html).toMatch(new RegExp(`<h2[^>]*>${escaped(heading)}</h2>`));
    }
  });

  it("names who is responsible and where to write", () => {
    expect(html).toContain(responsible);
    expect(html).toContain("privacy@pasteandtaste.app");
  });

  it("gives the code's figures for how long a session lasts", () => {
    expect(html).toContain(escaped(m.privacyKeptSessions));
    expect(m.privacyKeptSessions).toContain("90");
  });

  it("names the three processors, and the inbox the contact forwards to", () => {
    for (const name of ["Cloudflare", "Neon", "Resend", "Gmail"]) expect(html).toContain(name);
    expect(html).toMatch(/href="https:\/\/policies\.google\.com\/privacy"/);
  });

  it("links to both authorities a complaint can go to", () => {
    expect(html).toMatch(
      new RegExp(`href="https://www\\.aepd\\.es/"[^>]*>${escaped(m.privacyAepd)}</a>`),
    );
    expect(html).toMatch(
      new RegExp(
        `href="https://ico\\.org\\.uk/make-a-complaint/"[^>]*>${escaped(m.privacyIco)}</a>`,
      ),
    );
  });

  it("takes every value from the tokens", () => {
    const classes = [...html.matchAll(/class="([^"]*)"/g)].flatMap(([, list = ""]) =>
      list.split(/\s+/),
    );

    expect(classes.filter((name) => /[[(]/.test(name))).toEqual([]);
    expect(html).not.toContain("style=");
  });
});
