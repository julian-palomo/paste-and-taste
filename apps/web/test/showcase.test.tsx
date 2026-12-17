import { renderToString } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { messagesFor } from "../src/i18n/i18n.ts";
import { showcaseShown } from "../src/showcase/showcase-shown.ts";
import { ShowcaseView } from "../src/showcase/showcase-view.tsx";

describe("showcaseShown", () => {
  it.each([
    ["development", true],
    ["preview", true],
    ["production", false],
  ] as const)("in %s is %s", (environment, shown) => {
    expect(showcaseShown(environment)).toBe(shown);
  });
});

const count = (html: string, pattern: RegExp) => html.match(new RegExp(pattern, "g"))?.length ?? 0;

describe.each(["en", "es"] as const)("the showcase page in %s", (lang) => {
  const messages = messagesFor(lang);
  const html = renderToString(<ShowcaseView messages={messages} />);

  it("has its heading and every piece in every state", () => {
    expect(html).toContain(`<h1>${messages.showcaseHeading}</h1>`);
    // Buttons: main, secondary and text, each normal and disabled, main working,
    // main waiting for something typed, danger as a button and as a link, and
    // the form's submit.
    expect(count(html, /<button type="button"/)).toBe(11);
    expect(count(html, /<button[^>]*aria-busy="true"/)).toBe(1);
    expect(count(html, /<button[^>]*aria-disabled="true"/)).toBe(1);
    expect(count(html, /<a href="[^"]*"[^>]*bg-danger-button/)).toBe(1);
    expect(html).toContain(messages.showcaseDanger);
    expect(html).toContain(messages.showcaseDangerLink);
    expect(html).toContain(messages.showcaseDangerText);
    // Danger as text, and the sheet's trigger, drawn the same.
    expect(count(html, /<a href="[^"]*"[^>]*text-danger/)).toBe(2);
    // The sheets: the one that confirms, with its trigger drawn as danger text,
    // and the one that shows something, with a text trigger; each dialog holds
    // its content.
    expect(html).toContain(messages.showcaseSheet);
    expect(html).toContain(messages.showcaseSheetShows);
    // The main button in a floating bar, beside a text action.
    expect(html).toContain(messages.showcaseInBar);
    expect(count(html, /<button[^>]*class="[^"]*\bh-touch\b[^"]*\bbg-main-button/)).toBe(1);
    expect(count(html, /<dialog /)).toBe(2);
    expect(count(html, /<button type="submit"/)).toBe(1);
    expect(count(html, /<button[^>]*\sdisabled=""/)).toBe(3);
    expect(html).toContain(messages.showcaseText);
    // Text fields: with a hint, plain, with text (its label floated), with an
    // error, disabled, a short code, centred, read-only, with a unit inside,
    // with a label too long for it, an ingredient's row of four fields, each
    // named by its label and the row's legend, and one on a card.
    expect(count(html, /<input(?![^>]*type="checkbox")[^>]*>/)).toBe(14);
    expect(count(html, /<input[^>]*class="[^"]*\btext-center\b/)).toBe(1);
    expect(count(html, /<input[^>]*\sreadOnly=""/i)).toBe(1);
    expect(html).toContain(messages.showcaseWithSuffix);
    expect(html).toContain(messages.showcaseFloated);
    expect(html).toContain(messages.showcaseLongLabel);
    expect(html).toContain(messages.showcaseInRow);
    expect(html).toContain(messages.showcaseOnCard);
    expect(count(html, /aria-labelledby=/)).toBe(4);
    expect(count(html, /aria-invalid="true"/)).toBe(1);
    expect(html).toContain(messages.showcaseEmailError);
    // Checkboxes: unticked, ticked, disabled, and one with a bold part.
    expect(count(html, /<input[^>]*type="checkbox"/)).toBe(4);
    // One with a bold part in its label, as a cooking screen's ingredient has.
    expect(html).toMatch(/<strong>4<\/strong> /);
    expect(count(html, /<input[^>]*type="checkbox"[^>]*\schecked=""/)).toBe(1);
    expect(count(html, /<input[^>]*type="checkbox"[^>]*\sdisabled=""/)).toBe(1);
    expect(html).toContain(messages.showcaseRemember);
    // The card.
    expect(html).toContain(messages.showcaseCardBody);
  });

  // Every value comes from a token's utility: no arbitrary value (bg-[#fff]),
  // no variable (animate-(--x)) and no number Tailwind turns into a duration
  // with no token (duration-300), in any variant; and no inline style.
  // Every main button that waits on the server is as wide as its column, so
  // its working words have room ("One moment…" is longer than "Continue");
  // the showcase shows it as the screens use it.
  it("shows the working main button as wide as its column", () => {
    const working = /<button[^>]*aria-busy="true"[^>]*>/.exec(html)?.[0] ?? "";

    expect(working).toMatch(/class="[^"]*\bw-full\b/);
  });

  it("takes every value from the tokens", () => {
    const classes = [...html.matchAll(/class="([^"]*)"/g)].flatMap(([, list = ""]) =>
      list.split(/\s+/),
    );

    expect(classes.length).toBeGreaterThan(0);
    expect(classes.filter((name) => /[[(]/.test(name))).toEqual([]);
    expect(classes.filter((name) => /(^|:)(duration|delay)-\d/.test(name))).toEqual([]);
    expect(html).not.toContain("style=");
  });
});
