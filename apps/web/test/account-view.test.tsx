import { renderToString } from "react-dom/server";
import { describe, expect, it } from "vitest";
import {
  AccountDeletedView,
  AccountUnavailable,
  AccountView,
  DeleteQuestion,
} from "../src/account/account-view.tsx";
import { DeleteSheet } from "../src/account/delete-sheet.tsx";
import { messagesFor } from "../src/i18n/i18n.ts";

// Text as renderToString writes it.
const escaped = (text: string) =>
  text.replaceAll("&", "&amp;").replaceAll("'", "&#x27;").replaceAll('"', "&quot;");

const ACTIONS = { signOut: "/_serverFn/sign-out", signInAgain: "/_serverFn/sign-in-again" };
const DELETE = "/_serverFn/delete-account";
// A form tag posting to `action`, whatever order React writes its attributes in.
const postForm = (action: string) =>
  `<form(?=[^>]*\\saction="${action}")(?=[^>]*\\smethod="post")[^>]*>`;

describe.each(["en", "es"] as const)("in %s", (lang) => {
  const m = messagesFor(lang);

  describe("the account page", () => {
    const html = renderToString(
      <AccountView lang={lang} messages={m} email="cook@example.com" actions={ACTIONS} />,
    );

    it("has its heading and the address the user signs in with", () => {
      expect(html).toContain(`<h1>${escaped(m.accountHeading)}</h1>`);
      expect(html).toContain(escaped(m.accountSignedInWith));
      expect(html).toContain("<strong>cook@example.com</strong>");
    });

    it("signs out with a form, a text action", () => {
      expect(html).toMatch(new RegExp(`${postForm(ACTIONS.signOut)}.*?${m.signInSignOut}`));
    });

    // The language moved here from the top row: a link to this same page in
    // the other language, named by where it goes.
    it("changes the language with a row linking to this page in the other one", () => {
      const other = lang === "en" ? "es" : "en";
      const row = new RegExp(
        `<a href="/${other}/account" hrefLang="${other}" aria-label="${escaped(m.accountLanguageSwitch)}"[^>]*>.*?${escaped(m.accountLanguage)}.*?${escaped(m.accountLanguageName)}.*?</a>`,
        "i",
      );

      expect(html).toMatch(row);
    });

    // Settings and information live here on signed-in screens, not in a
    // footer on each one (DESIGN.md): privacy is a row like the language's.
    it("links the privacy page with a row in the same card as the language", () => {
      const card = /<div class="[^"]*rounded-card[^"]*">(.*?)<\/div>/.exec(html)?.[1] ?? "";
      const rows = card.match(/<a [^>]*>.*?<\/a>/g) ?? [];

      expect(rows).toHaveLength(2);
      expect(rows[1]).toMatch(new RegExp(`^<a href="/${lang}/privacy"`));
      expect(rows[1]).toContain(`>${escaped(m.accountPrivacy)}</span>`);
      expect(rows[1]).toMatch(/<span aria-hidden="true">›<\/span>/);
    });

    // A link, so with no JavaScript it opens the question's own page.
    it("has the red button, a link to the question", () => {
      expect(html).toContain(escaped(m.accountDeleteSummary));
      expect(html).toMatch(
        new RegExp(
          `<a href="/${lang}/account/delete"[^>]*bg-danger-button[^>]*>${escaped(m.accountDelete)}</a>`,
        ),
      );
      expect(html.match(/(?<![\w:-])bg-(danger|main)-button(?![\w-])/g)).toHaveLength(1);
    });
  });

  it("says when the account can't be read", () => {
    const html = renderToString(<AccountUnavailable messages={m} />);

    expect(html).toContain(`<h1>${escaped(m.accountHeading)}</h1>`);
    expect(html).toContain(escaped(m.accountUnreachable));
  });

  describe("the question", () => {
    const page = renderToString(
      <DeleteQuestion
        lang={lang}
        messages={m}
        action={DELETE}
        actions={ACTIONS}
        error={undefined}
      />,
    );

    it("lists what goes, and says it can't be undone", () => {
      expect(page).toContain(`<h1>${escaped(m.accountDeleteQuestion)}</h1>`);
      expect(page).toContain(escaped(m.accountDeleteBeforeList));
      const items = [...page.matchAll(/<li[^>]*>(.*?)<\/li>/g)].map(([, text]) => text);
      expect(items).toEqual(
        [
          m.accountDeleteItemAddress,
          m.accountDeleteItemRecipes,
          m.accountDeleteItemPasskeys,
          m.accountDeleteItemSessions,
        ].map(escaped),
      );
      expect(page).toContain(escaped(m.accountDeleteCannotUndo));
    });

    it("deletes with one form, posted to the delete, with the page's language", () => {
      expect(page.match(/<form /g)).toHaveLength(1);
      expect(page).toMatch(
        new RegExp(`${postForm(DELETE)}<input type="hidden" name="lang" value="${lang}"/>`),
      );
      expect(page).toMatch(
        new RegExp(
          `<button type="submit"[^>]*bg-danger-button[^>]*>${escaped(m.accountDeleteConfirm)}</button>`,
        ),
      );
    });

    // On the page, cancelling is a link back: it sends no form.
    it("on its page, cancels with a link back to the account", () => {
      expect(page).toMatch(
        new RegExp(`<a href="/${lang}/account"[^>]*>${escaped(m.accountDeleteCancel)}</a>`),
      );
    });

    it.each(["unreachable", "api-error"] as const)("shows the %s error", (error) => {
      const html = renderToString(
        <DeleteQuestion lang={lang} messages={m} action={DELETE} actions={ACTIONS} error={error} />,
      );
      const text = error === "unreachable" ? m.accountDeleteUnreachable : m.accountDeleteApiError;

      expect(html).toContain(`<p role="alert">${escaped(text)}</p>`);
      expect(html).toMatch(new RegExp(postForm(DELETE)));
    });

    // A delete can't succeed until the user signs in again, so that is the
    // step's one filled button, and there is no delete form.
    it("after a 403, says why and offers to sign in again instead of deleting", () => {
      const html = renderToString(
        <DeleteQuestion
          lang={lang}
          messages={m}
          action={DELETE}
          actions={ACTIONS}
          error="sign-in-again"
        />,
      );

      expect(html).toContain(`<p role="alert">${escaped(m.accountDeleteSignInAgain)}</p>`);
      expect(html).toMatch(
        new RegExp(
          `${postForm(ACTIONS.signInAgain)}<input type="hidden" name="lang" value="${lang}"/>`,
        ),
      );
      expect(html).toContain(`>${escaped(m.accountSignInAgain)}</button>`);
      expect(html).not.toContain(`action="${DELETE}"`);
      expect(html.match(/(?<![\w:-])bg-(danger|main)-button(?![\w-])/g)).toHaveLength(1);
    });
  });

  describe("the sheet", () => {
    const html = renderToString(
      <DeleteSheet lang={lang} messages={m} action={DELETE} actions={ACTIONS} />,
    );
    const inside = /<dialog[^>]*>(.*)<\/dialog>/.exec(html)?.[1] ?? "";

    // With no JavaScript the link opens the question's page; once it runs, a
    // click opens the dialog instead.
    it("is opened by the red button, still a link to the question's page", () => {
      expect(html).toMatch(
        new RegExp(
          `<a href="/${lang}/account/delete"[^>]*bg-danger-button[^>]*>${escaped(m.accountDelete)}</a>`,
        ),
      );
    });

    it("holds the same question and the same form, and rises from the bottom", () => {
      expect(html).toMatch(/<dialog[^>]*class="[^"]*animate-rise/);
      expect(inside).toContain(`<h2`);
      expect(inside).toContain(escaped(m.accountDeleteQuestion));
      expect(inside.match(/<li/g)).toHaveLength(4);
      expect(inside).toMatch(
        new RegExp(`${postForm(DELETE)}<input type="hidden" name="lang" value="${lang}"/>`),
      );
    });

    // A method="dialog" form closes the dialog and submits nothing (MDN,
    // <dialog>): cancelling sends no request.
    it("cancels with a dialog form, which sends nothing", () => {
      expect(inside).toMatch(
        new RegExp(
          `<form method="dialog"[^>]*><button type="submit"[^>]*>${escaped(m.accountDeleteCancel)}</button></form>`,
        ),
      );
      expect(inside).not.toContain(`href="/${lang}/account"`);
    });

    // showModal() focuses the control marked autofocus, or else the first one,
    // which would be the confirm: Enter to open and Enter again would delete.
    // The cancel takes the focus, so a second Enter only closes the sheet.
    it("opens with the focus on cancel, never on the confirm", () => {
      const buttons = [...inside.matchAll(/<button[^>]*>[^<]*<\/button>/g)].map(([tag]) => tag);
      const confirm = buttons.find((tag) => tag.includes(escaped(m.accountDeleteConfirm))) ?? "";
      const cancel = buttons.find((tag) => tag.includes(escaped(m.accountDeleteCancel))) ?? "";

      expect(cancel).toMatch(/\sautofocus=""/i);
      expect(confirm).not.toMatch(/autofocus/i);
      expect(inside.match(/autofocus/gi)).toHaveLength(1);
    });

    // On its own page nothing takes the focus: opening it focuses nothing.
    it("on its page, marks nothing to take the focus", () => {
      const page = renderToString(
        <DeleteQuestion
          lang={lang}
          messages={m}
          action={DELETE}
          actions={ACTIONS}
          error={undefined}
        />,
      );

      expect(page).not.toMatch(/autofocus/i);
    });
  });

  it("the page after says the account is gone and links home", () => {
    const html = renderToString(<AccountDeletedView lang={lang} messages={m} />);

    expect(html).toContain(`<h1>${escaped(m.accountDeletedHeading)}</h1>`);
    expect(html).toContain(escaped(m.accountDeletedBody));
    expect(html).toMatch(
      new RegExp(`<a href="/${lang}"[^>]*bg-main-button[^>]*>${escaped(m.accountDeletedHome)}</a>`),
    );
  });

  it("takes every value from the tokens", () => {
    const html = [
      renderToString(
        <AccountView lang={lang} messages={m} email="cook@example.com" actions={ACTIONS} />,
      ),
      renderToString(
        <DeleteQuestion
          lang={lang}
          messages={m}
          action={DELETE}
          actions={ACTIONS}
          error="sign-in-again"
        />,
      ),
      renderToString(<AccountDeletedView lang={lang} messages={m} />),
    ].join("");
    const classes = [...html.matchAll(/class="([^"]*)"/g)].flatMap(([, list = ""]) =>
      list.split(/\s+/),
    );

    expect(classes.filter((name) => /[[(]/.test(name))).toEqual([]);
    expect(html).not.toContain("style=");
  });
});
