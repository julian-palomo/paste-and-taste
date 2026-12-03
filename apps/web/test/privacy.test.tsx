import { renderToString } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { messagesFor } from "../src/i18n/i18n.ts";
import { PrivacyView } from "../src/privacy/privacy-view.tsx";
import { PASSKEY_MARK_MAX_AGE_S } from "../src/sign-in/passkey-mark.ts";

// Text as renderToString writes it.
const escaped = (text: string) =>
  text.replaceAll("&", "&amp;").replaceAll("'", "&#x27;").replaceAll('"', "&quot;");

// The view takes only its texts: no session, no cookie and no API, so it
// renders the same for anyone, signed in or not.
describe.each([
  ["en", "Julian Palomo", "close the browser", "the app's domain", "sessions"],
  ["es", "Julián Palomo", "cerrar el navegador", "el dominio de la app", "sesiones"],
] as const)("the privacy page in %s", (lang, responsible, closing, appDomain, sessions) => {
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

  // Opening the sign-in page asks for nothing: the passkey's options, and
  // their 5-minute cookie, come when the email field gets the focus.
  it("says the passkey's cookie and the IP's count start at the email field, not on opening the page", () => {
    const field = lang === "es" ? "campo del correo" : "email field";
    // A tap or the first key in it: typing counts too.
    const typing = lang === "es" ? "empiezas a escribir" : "start typing";
    const typingLimits = lang === "es" ? "empezar a escribir" : "starting to type";
    expect(m.privacyCookiePasskey).toContain(typing);
    expect(m.privacyKeptLimits).toContain(typingLimits);

    expect(m.privacyCookiePasskey).toContain(field);
    expect(m.privacyKeptLimits).toContain(field);
    for (const text of [m.privacyCookiePasskey, m.privacyKeptLimits]) {
      expect(text).not.toMatch(/está abierta|is open|abrir la página|opening the sign-in page/);
    }
  });

  // The mark that a passkey was used here: named, and its year is the code's.
  it("names the passkey mark, for the year the code keeps it", () => {
    expect(html).toContain(escaped(m.privacyCookiePasskeyMark));
    expect(m.privacyCookiePasskeyMark).toContain(lang === "es" ? "un año" : "a year");
    expect(PASSKEY_MARK_MAX_AGE_S).toBe(365 * 24 * 60 * 60);
  });

  it("gives the code's figures for how long a session lasts", () => {
    expect(html).toContain(escaped(m.privacyKeptSessions));
    expect(m.privacyKeptSessions).toContain("90");
  });

  // A session keeps no IP address or browser
  // (docs/adr/2026-12-02-sessions-keep-no-ip-or-browser.md). Closing the
  // browser still ends one, so that phrase is the only mention left.
  it("says a session keeps neither the IP address nor the browser", () => {
    const rest = m.privacyKeptSessions.replace(closing, "");

    expect(m.privacyKeptSessions).toContain(closing);
    expect(rest).not.toMatch(/\bIP\b/);
    expect(rest).not.toMatch(/browser|navegador/i);
  });

  it("gives no reason for an IP address or browser a session doesn't keep", () => {
    expect(Object.keys(m)).not.toContain("privacyBasesSession");
    expect(m.privacyBasesService).toContain(sessions);
    expect(html).toContain(escaped(m.privacyBasesService));
  });

  it("says Cloudflare runs the app's domain, not its own", () => {
    expect(m.privacyCloudflare).toContain(appDomain);
  });

  // The account page is a 404 where the login doesn't run, production
  // included, and this page answers everywhere: it names the page, with no link.
  it("says the account is deleted from the account page, with no link to it", () => {
    expect(m.privacyDelete).toContain(m.accountHeading);
    expect(m.privacyDelete).toContain(m.accountDelete);
    expect(m.privacyDelete).toContain("privacy@pasteandtaste.app");
    expect(m.privacyDelete).not.toMatch(/no button|no hay un botón/);
    expect(html).toContain(escaped(m.privacyDelete));
    expect(html).not.toMatch(/href="\/(en|es)\/account/);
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
