import { renderToString } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { messagesFor } from "../src/i18n/i18n.ts";
import { PasskeyFirstForm, PasskeySignInForm } from "../src/sign-in/passkey-view.tsx";

// Text as renderToString writes it.
const escaped = (text: string) => text.replaceAll("&", "&amp;").replaceAll("'", "&#x27;");
const classesOf = (tag: string) => /\sclass="([^"]*)"/.exec(tag)?.[1]?.split(" ") ?? [];

describe.each(["en", "es"] as const)("the passkey sign-in, in %s", (lang) => {
  const m = messagesFor(lang);
  const html = renderToString(<PasskeySignInForm messages={m} onSubmit={() => {}} />);

  it("is still a button with its form, sent as a text action", () => {
    const form = /<form[^>]*>(.*)<\/form>/.exec(html)?.[1] ?? "";
    const button = /<button[^>]*>([^<]*)<\/button>/.exec(form);

    expect(button?.[0]).toMatch(/^<button type="submit"/);
    expect(button?.[1]).toBe(escaped(m.signInWithPasskey));
    expect(classesOf(button?.[0] ?? "")).toContain("underline");
    expect(classesOf(button?.[0] ?? "")).not.toContain("bg-chip");
  });

  // "o" between the two ways in, for the eye only: a screen reader reads the
  // two buttons and needs no word between them.
  it("comes after a divider that screen readers skip", () => {
    const divider = /<div[^>]*aria-hidden="true"[^>]*>(.*?)<\/div>/.exec(html);

    expect(divider?.[1]).toContain(`>${m.signInOr}<`);
    expect(html.indexOf(divider?.[0] ?? "<none>")).toBeLessThan(html.indexOf("<form"));
  });

  it("has no heading and no box of its own", () => {
    expect(html).not.toContain("<h2");
    expect(html).not.toContain('type="checkbox"');
  });
});

// Passkey-first's button: with no JavaScript, or a browser that can't, the
// form goes to the email step; with it, passkey.tsx runs the passkey instead.
describe.each(["en", "es"] as const)("the passkey-first button, in %s", (lang) => {
  const m = messagesFor(lang);
  const html = renderToString(<PasskeyFirstForm lang={lang} messages={m} next="/es/recipes" />);

  it("is a GET form to the email step, keeping the page asked for", () => {
    expect(html).toMatch(new RegExp(`^<form[^>]*action="/${lang}/sign-in"[^>]*method="get"`));
    expect(html).toContain('<input type="hidden" name="step" value="email"/>');
    expect(html).toContain('<input type="hidden" name="next" value="/es/recipes"/>');
  });

  it("holds the one main button, as wide as the column", () => {
    const button = /<button[^>]*>([^<]*)<\/button>/.exec(html);

    expect(button?.[0]).toMatch(/^<button type="submit"/);
    expect(button?.[1]).toBe(escaped(m.signInWithYourPasskey));
    expect(classesOf(button?.[0] ?? "")).toEqual(
      expect.arrayContaining(["w-full", "bg-main-button"]),
    );
  });
});
