import { renderToString } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { type Language, messagesFor } from "../src/i18n/i18n.ts";
import { type Working, WorkingContext } from "../src/pieces/working.tsx";
import { PasskeyFirstForm } from "../src/sign-in/passkey-view.tsx";
import type { SignInErrorKind } from "../src/sign-in/relay.ts";
import type { Session } from "../src/sign-in/sign-in.ts";
import { SignInView } from "../src/sign-in/sign-in-view.tsx";

const actions = {
  sendCode: "/_serverFn/send-code",
  signIn: "/_serverFn/sign-in",
  changeAddress: "/_serverFn/change-address",
  signOut: "/_serverFn/sign-out",
};
const signedOut: Session = { kind: "signed-out" };
const signedIn: Session = {
  kind: "signed-in",
  user: { id: "u1", email: "ana@example.com", name: "Ana" },
  hasPasskey: false,
};
const sent = { email: "ana@example.com", sentAt: 1 };
const resent = { ...sent, resent: true as const };

type RenderProps = {
  session?: Session;
  pending?: { email: string; sentAt?: number; resent?: true; remember?: true };
  error?: SignInErrorKind;
  step?: "passkey" | "passkey-added" | "email";
  next?: string;
  byInvitation?: boolean;
  passkeyUsed?: boolean;
  codeWritten?: boolean;
  codeMissing?: boolean;
};

function SignInViewFor({ lang, ...props }: RenderProps & { lang: Language }) {
  return (
    <SignInView
      lang={lang}
      messages={messagesFor(lang)}
      session={props.session ?? signedOut}
      pending={props.pending}
      error={props.error}
      step={props.step}
      next={props.next}
      byInvitation={props.byInvitation ?? false}
      actions={actions}
      passkeySignIn={null}
      passkeyRegister={null}
      passkeyUsed={props.passkeyUsed ?? false}
      codeWritten={props.codeWritten}
      codeMissing={props.codeMissing}
      passkeyFirst={<PasskeyFirstForm lang={lang} messages={messagesFor(lang)} next={props.next} />}
    />
  );
}

const render = (lang: Language, props: RenderProps = {}) =>
  renderToString(<SignInViewFor lang={lang} {...props} />);

const inputs = (html: string) => [...html.matchAll(/<input[^>]*>/g)].map(([tag]) => tag);
const attribute = (tag: string, name: string) =>
  new RegExp(`\\s${name}="([^"]*)"`, "i").exec(tag)?.[1];
const escapeRegExp = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const textOf = (html: string, id: string) =>
  new RegExp(`id="${escapeRegExp(id)}"[^>]*>([^<]*)<`).exec(html)?.[1];
// Text as renderToString writes it.
const escaped = (text: string) => text.replaceAll("&", "&amp;").replaceAll("'", "&#x27;");

const errorText = (lang: Language, kind: SignInErrorKind) => {
  const m = messagesFor(lang);
  return {
    "invalid-email": m.signInErrorInvalidEmail,
    "too-many-codes": m.signInErrorTooManyCodes,
    "wrong-code": m.signInErrorWrongCode,
    "too-many": m.signInErrorTooMany,
    unreachable: m.signInErrorUnreachable,
    "too-soon": m.signInErrorTooSoon,
    "start-again": m.signInErrorStartAgain,
    "passkey-failed": m.signInErrorPasskeyFailed,
    "passkey-not-created": m.signInErrorPasskeyNotCreated,
    "code-not-sent": m.signInErrorCodeNotSent,
  }[kind];
};

describe.each(["en", "es"] as const)("in %s", (lang) => {
  const m = messagesFor(lang);

  describe("the address step", () => {
    it("asks for the email address and sends it to the code form", () => {
      const html = render(lang);
      const email = inputs(html).find((tag) => attribute(tag, "name") === "email") ?? "";

      expect(html).toContain(`<h1>${m.signInHeading}</h1>`);
      expect(attribute(email, "type")).toBe("email");
      // webauthn last: the browser offers this site's passkeys among the
      // field's suggestions, while a conditional request waits.
      expect(attribute(email, "autocomplete")).toBe("email webauthn");
      expect(html).toMatch(new RegExp(`<form[^>]*action="${actions.sendCode}"[^>]*method="post"`));
      expect(html).toMatch(new RegExp(`<input type="hidden" name="lang" value="${lang}"/>`));
      expect(html).not.toContain("autofocus");
    });

    // What the screen already shows needs no line: the code is the next
    // step's, and the divider stands where the passkey's heading was.
    it("shows neither the code hint nor a passkey heading", () => {
      const html = render(lang);

      for (const text of [
        "Te enviamos un código de 6 dígitos para entrar.",
        "We send you a 6-digit code to sign in.",
        "O entra con una llave de acceso",
        "Or sign in with a passkey",
      ]) {
        expect(html).not.toContain(escaped(text));
      }
    });

    // Asked once, for both ways in: the code step carries it on, and the
    // passkey reads this box.
    it("asks to keep the session once, between the field and the main button", () => {
      const html = render(lang);
      const boxes = inputs(html).filter((tag) => attribute(tag, "name") === "remember");
      const form =
        new RegExp(`<form[^>]*action="${actions.sendCode}"[^>]*>(.*?)</form>`).exec(html)?.[1] ??
        "";

      expect(boxes).toHaveLength(1);
      expect(attribute(boxes[0] ?? "", "type")).toBe("checkbox");
      expect(attribute(boxes[0] ?? "", "checked")).toBeUndefined();
      expect(form.indexOf('name="email"')).toBeGreaterThan(-1);
      expect(form.indexOf('name="remember"')).toBeGreaterThan(form.indexOf('name="email"'));
      expect(form.indexOf(`>${escaped(m.signInSendCode)}<`)).toBeGreaterThan(
        form.indexOf('name="remember"'),
      );
      const row = /<div[^>]*>(?=<label[^>]*>(?:(?!<\/label>).)*name="remember")/.exec(form)?.[0];
      expect(attribute(row ?? "", "class")?.split(" ")).toContain("justify-center");
    });

    it("comes back with the box ticked when it was ticked before an error", () => {
      const html = render(lang, {
        pending: { email: "ana@", remember: true },
        error: "invalid-email",
      });
      const box = inputs(html).find((tag) => attribute(tag, "name") === "remember") ?? "";

      expect(box).toMatch(/\schecked=""/);
    });

    // The passkey, its divider and its autofill need JavaScript: the HTML
    // the server sends is the code's form alone, as with no JavaScript.
    it("sends, with no JavaScript, only the code's form", () => {
      const html = render(lang, { next: "/es/recipes" });
      const forms = html.match(/<form[^>]*>/g) ?? [];

      expect(forms).toHaveLength(1);
      expect(forms[0]).toContain(`action="${actions.sendCode}"`);
      expect(inputs(html).map((tag) => attribute(tag, "name"))).toEqual([
        "lang",
        "next",
        "email",
        "remember",
      ]);
      expect(html).not.toContain(escaped(m.signInWithPasskey));
      expect(html).not.toContain(`>${m.signInOr}<`);
    });

    it("shows again the address typed before an error", () => {
      const html = render(lang, { pending: { email: "ana@" }, error: "invalid-email" });
      const email = inputs(html).find((tag) => attribute(tag, "name") === "email") ?? "";

      expect(attribute(email, "value")).toBe("ana@");
    });
  });

  // The API answers an address that isn't invited as it answers one that is,
  // so the line is for everyone, on the address step, before the form.
  describe("while sign-up is by invitation", () => {
    const line = escaped(m.signInInvitedOnly);

    it("says so on the address step, before the form", () => {
      const html = render(lang, { byInvitation: true });

      expect(html).toMatch(new RegExp(`<p[^>]*>${escapeRegExp(line)}</p>`));
      expect(html.indexOf(line)).toBeLessThan(html.indexOf("<form"));
    });

    it("says nothing of it when sign-up is open", () => {
      expect(render(lang, { byInvitation: false })).not.toContain(line);
    });

    it.each([
      ["the code step", { pending: sent }],
      ["the code step with the notice", { pending: resent }],
      ["the signed-in page", { session: signedIn }],
      ["the passkey offer", { session: signedIn, step: "passkey" as const }],
    ])("doesn't repeat it on %s", (_, props) => {
      expect(render(lang, { ...props, byInvitation: true })).not.toContain(line);
    });

    // The page can't know a code reached the address, so the code step and
    // its notice say only what it knows; with sign-up open they say it went out.
    it.each([
      [true, m.signInCodeSentToIfInvited, m.signInCodeSentTo],
      [false, m.signInCodeSentTo, m.signInCodeSentToIfInvited],
    ])(
      "with byInvitation %s, the code step says where the code went in its own words",
      (byInvitation, shown, hidden) => {
        // React writes <!-- --> between two text nodes; neither a reader nor the eye sees it.
        const html = render(lang, { pending: sent, byInvitation }).replaceAll("<!-- -->", "");

        expect(html).toContain(`${escaped(shown)} <strong>ana@example.com</strong>`);
        expect(html).not.toContain(escaped(hidden));
      },
    );

    it.each([
      [true, m.signInCodeResentIfInvited, m.signInCodeResent],
      [false, m.signInCodeResent, m.signInCodeResentIfInvited],
    ])(
      "with byInvitation %s, the notice says another code was asked for in its own words",
      (byInvitation, shown, hidden) => {
        const html = render(lang, { pending: resent, byInvitation });

        expect(html).toContain(escaped(shown));
        expect(html).not.toContain(escaped(hidden));
      },
    );
  });

  describe("the code step", () => {
    it("asks for the six digits", () => {
      const html = render(lang, { pending: sent });
      const code = inputs(html).find((tag) => attribute(tag, "name") === "code") ?? "";

      expect(attribute(code, "inputmode")).toBe("numeric");
      expect(attribute(code, "autocomplete")).toBe("one-time-code");
      expect(attribute(code, "maxlength")).toBe("6");
      expect(html).toMatch(new RegExp(`<form[^>]*action="${actions.signIn}"`));
    });

    // The email step asked already: no box here, and the choice goes on in a
    // hidden field of both forms that send the code's address.
    it("shows no box", () => {
      for (const pending of [sent, { ...sent, remember: true as const }]) {
        const html = render(lang, { pending });

        expect(html).not.toContain('type="checkbox"');
        expect(html).not.toContain(escaped(m.signInRemember));
      }
    });

    it.each([actions.signIn, actions.sendCode])(
      "carries a ticked box on in the form to %s, and nothing when unticked",
      (action) => {
        const form = (pending: typeof sent & { remember?: true }) =>
          new RegExp(`<form[^>]*action="${action}"[^>]*>(.*?)</form>`).exec(
            render(lang, { pending }),
          )?.[1] ?? "";

        expect(form({ ...sent, remember: true })).toContain(
          '<input type="hidden" name="remember" value="on"/>',
        );
        expect(form(sent)).not.toContain('name="remember"');
      },
    );

    // The button waits for the six digits: with JavaScript, CSS gives the
    // waiting look while the field is empty (`:placeholder-shown`, a space as
    // placeholder, nothing shown) and the script adds aria-disabled; with no
    // JavaScript the server's HTML is active, as before.
    it("is active in the server's HTML, and marked for the waiting look", () => {
      const html = render(lang, { pending: sent });
      const code = inputs(html).find((tag) => attribute(tag, "name") === "code") ?? "";
      const form = new RegExp(`<form[^>]*action="${actions.signIn}"[^>]*>`).exec(html)?.[0] ?? "";

      expect(html).not.toMatch(/\saria-disabled="/);
      expect(attribute(code, "placeholder")).toBe(" ");
      expect(form).toContain("data-waits-for-code");
    });

    it("once the script knows the code isn't written, says the button waits", () => {
      const html = render(lang, { pending: sent, codeWritten: false });
      const enter =
        (html.match(/<button[^>]*>.*?<\/button>/g) ?? []).find((tag) =>
          tag.includes(`>${escaped(m.signInEnter)}<`),
        ) ?? "";

      expect(enter).toContain('aria-disabled="true"');
      expect(enter).not.toMatch(/\sdisabled=""/);
    });

    // A press before the six digits says why on the field, which is marked
    // invalid and names the words, so a screen reader reads them with it.
    it("after a press before the code, says why on the field", () => {
      const html = render(lang, { pending: sent, codeWritten: false, codeMissing: true });
      const code = inputs(html).find((tag) => attribute(tag, "name") === "code") ?? "";
      const described = attribute(code, "aria-describedby")?.split(" ") ?? [];

      expect(attribute(code, "aria-invalid")).toBe("true");
      expect(described.map((id) => textOf(html, id))).toContain(escaped(m.signInCodeMissing));
    });

    it("says nothing of it before a press", () => {
      const html = render(lang, { pending: sent, codeWritten: false });

      expect(html).not.toContain(escaped(m.signInCodeMissing));
    });

    // The six digits are a short code: centred and a little spaced. The
    // email step's address stays at the left.
    it("centres the code's digits, and only those", () => {
      const classesOf = (html: string, name: string) =>
        attribute(
          inputs(html).find((tag) => attribute(tag, "name") === name) ?? "",
          "class",
        )?.split(" ") ?? [];

      expect(classesOf(render(lang, { pending: sent }), "code")).toEqual(
        expect.arrayContaining(["text-center", "tracking-code"]),
      );
      expect(classesOf(render(lang), "email")).not.toContain("text-center");
    });

    it("has the words for a press before the code", () => {
      expect(m.signInCodeMissing).toBe(
        lang === "es" ? "Escribe los 6 dígitos del código." : "Type the 6 digits of the code.",
      );
    });

    // As docs/product.md says: always on the screen, not behind a link.
    it("always shows the address, sending again, and the spam reminder", () => {
      const html = render(lang, { pending: sent });

      expect(html).toContain("ana@example.com");
      expect(html).toContain(escaped(m.signInSpam));
      expect(html).toContain(escaped(m.signInResend));
      expect(html).toMatch(
        /<form[^>]*action="\/_serverFn\/send-code"[^>]*>.*<input type="hidden" name="email" value="ana@example.com"\/>/,
      );
      expect(html).toMatch(new RegExp(`<form[^>]*action="${actions.changeAddress}"`));
      expect(html).not.toContain("<details");
    });
  });

  // After "Enviar otro código": a notice, not an alert, in a soft card with a
  // drawing, read out with the code field, which takes the focus because the
  // page came back from a form.
  describe("another code sent", () => {
    const card = (html: string) => /<div[^>]*\bbg-accent-soft\b[^>]*>(.*?)<\/div>/.exec(html)?.[1];
    // The card's own opening tag, whatever the order of its attributes.
    const cardTag = (html: string) => /<div[^>]*\bbg-accent-soft\b[^>]*>/.exec(html)?.[0] ?? "";

    it("says so in a card with the envelope, which screen readers skip", () => {
      const html = render(lang, { pending: resent });
      const inside = card(html) ?? "";

      expect(inside).toMatch(/^<svg[^>]*aria-hidden="true"/);
      expect(inside).toContain(escaped(m.signInCodeResent));
      expect(cardTag(html)).not.toMatch(/\srole=/);
      expect(inside).not.toContain("danger");
    });

    it("carries its movement: the card arrives, the envelope hops, the tick draws late", () => {
      const html = render(lang, { pending: resent });
      const inside = card(html) ?? "";

      expect(cardTag(html)).toMatch(/\banimate-arrive\b/);
      expect(inside).toMatch(/^<svg[^>]*\banimate-hop\b/);
      expect(inside).toMatch(/<path[^>]*\banimate-draw-late\b/);
    });

    it("is named first by the code field, which alone has the focus", () => {
      const html = render(lang, { pending: resent });
      const focused = inputs(html).filter((tag) => /\sautofocus=""/.test(tag));

      expect(focused).toHaveLength(1);
      const [tag = ""] = focused;
      expect(attribute(tag, "name")).toBe("code");
      expect(attribute(tag, "aria-invalid")).toBeUndefined();
      const [first = ""] = attribute(tag, "aria-describedby")?.split(" ") ?? [];
      expect(textOf(html, first)).toBe(escaped(m.signInCodeResent));
    });

    it("isn't there after the first code, and the field has no focus", () => {
      const html = render(lang, { pending: sent });

      expect(card(html)).toBeUndefined();
      expect(html).not.toContain(escaped(m.signInCodeResent));
      expect(html).not.toContain("autofocus");
    });

    it("gives way to an error: a wrong code after it shows the error alone", () => {
      const html = render(lang, { pending: resent, error: "wrong-code" });

      expect(card(html)).toBeUndefined();
      expect(html).toContain(escaped(errorText(lang, "wrong-code")));
    });

    it.each([
      ["the email step", { pending: { email: "ana@example.com", resent: true as const } }],
      ["the signed-in page", { session: signedIn, pending: resent }],
      ["the passkey offer", { session: signedIn, step: "passkey" as const, pending: resent }],
    ])("never shows on %s", (_, props) => {
      expect(render(lang, props)).not.toContain(escaped(m.signInCodeResent));
    });
  });

  // Round 14: one wide main button per step, and the other
  // two actions as text buttons side by side, each still its own form.
  describe("round 14", () => {
    const button = (html: string, label: string) =>
      new RegExp(`<button[^>]*>${escapeRegExp(escaped(label))}</button>`).exec(html)?.[0] ?? "";
    const classes = (tag: string) => attribute(tag, "class")?.split(" ") ?? [];

    it.each([
      ["the email step", {}, m.signInSendCode],
      ["the code step", { pending: sent }, m.signInEnter],
    ])("on %s, the main button spans the column and is never disabled", (_, props, label) => {
      const tag = button(render(lang, props), label);

      expect(classes(tag)).toContain("w-full");
      expect(tag).not.toMatch(/\sdisabled=""/);
    });

    it.each([
      [m.signInResend, actions.sendCode, ["lang", "email"]],
      [m.signInChangeAddress, actions.changeAddress, ["lang"]],
    ])("sends %s from its own form, as a text button", (label, action, hidden) => {
      const html = render(lang, { pending: sent, next: "/es/recipes" });
      const form =
        new RegExp(`<form[^>]*action="${action}"[^>]*>(.*?)</form>`).exec(html)?.[1] ?? "";
      const tag = button(form, label);

      expect(tag).toMatch(/^<button type="submit"/);
      for (const name of [...hidden, "next"])
        expect(form).toContain(`type="hidden" name="${name}"`);
      expect(classes(tag)).toContain("underline");
      expect(classes(tag)).not.toContain("bg-chip");
    });

    // The texts round 14 removed, written out since their keys are gone.
    it("shows neither removed hint", () => {
      const html = render(lang, { pending: sent });

      for (const text of [
        "Puedes pedir otro código un minuto después del anterior.",
        "You can ask for another code a minute after the last one.",
        "Los 6 dígitos del correo.",
        "The 6 digits in the email.",
      ]) {
        expect(html).not.toContain(escaped(text));
      }
    });
  });

  // Each error, on the step it comes back to: its text from the translation
  // files, tied to the step's field, which alone has the focus, so a screen
  // reader reads the field with its error, with or without JavaScript.
  it.each([
    ["invalid-email", {}, "email"],
    ["too-many-codes", {}, "email"],
    ["too-many", {}, "email"],
    ["unreachable", {}, "email"],
    ["start-again", {}, "email"],
    ["code-not-sent", {}, "email"],
    ["wrong-code", { pending: sent }, "code"],
    ["too-many", { pending: sent }, "code"],
    ["unreachable", { pending: sent }, "code"],
  ] as const)("%s, %o, is on the %s field, which has the focus", (kind, props, field) => {
    const html = render(lang, { ...props, error: kind });
    const focused = inputs(html).filter((tag) => /\sautofocus=""/.test(tag));

    expect(focused).toHaveLength(1);
    const [tag = ""] = focused;
    expect(attribute(tag, "name")).toBe(field);
    expect(attribute(tag, "aria-invalid")).toBe("true");
    const described = attribute(tag, "aria-describedby")?.split(" ") ?? [];
    expect(described.map((id) => textOf(html, id))).toContain(escaped(errorText(lang, kind)));
  });

  // Each step shows only the errors that come back to it. An address with
  // another step's error, from a reload or going back once the cookie is gone
  // or changed, shows nothing and gives no field the focus.
  it.each([
    ["too-soon", {}],
    ["wrong-code", {}],
    ["too-soon", { pending: { email: "ana@example.com" } }],
    ["wrong-code", { pending: { email: "ana@example.com" } }],
    ["invalid-email", { pending: sent }],
    ["too-many-codes", { pending: sent }],
    ["start-again", { pending: sent }],
    ["code-not-sent", { pending: sent }],
  ] as const)("%s, %o, belongs to the other step and shows nothing", (kind, props) => {
    const html = render(lang, { ...props, error: kind });

    expect(html).not.toContain(escaped(errorText(lang, kind)));
    expect(html).not.toContain("autofocus");
    expect(html).not.toContain('aria-invalid="true"');
  });

  // Asking again too soon is about the button, not the code typed: a line of
  // its own where the notice goes, read out with the code field, which keeps
  // the focus and isn't marked as wrong.
  it("asking again too soon says so on its own line, read out with the code field", () => {
    const html = render(lang, { pending: resent, error: "too-soon" });
    const focused = inputs(html).filter((tag) => /\sautofocus=""/.test(tag));

    expect(focused).toHaveLength(1);
    const [tag = ""] = focused;
    expect(attribute(tag, "name")).toBe("code");
    expect(attribute(tag, "aria-invalid")).toBeUndefined();
    const [first = ""] = attribute(tag, "aria-describedby")?.split(" ") ?? [];
    expect(textOf(html, first)).toBe(escaped(errorText(lang, "too-soon")));
    const line = new RegExp(`<p[^>]*id="${escapeRegExp(first)}"[^>]*>`).exec(html)?.[0] ?? "";
    expect(line).toContain("text-center");
    expect(line).not.toContain("role=");
    expect(line).not.toContain("danger");
    expect(html).not.toContain(escaped(m.signInCodeResent));
    expect(html.indexOf(`id="${first}"`)).toBeLessThan(html.indexOf('name="code"'));
  });

  it.each([
    ["the address step", {}],
    ["the passkey offer", { session: signedIn, step: "passkey" as const }],
  ])("a failed passkey says so in its own words, on %s", (_, props) => {
    const html = render(lang, { ...props, error: "passkey-failed" });

    expect(html).toContain(`<p role="alert">${escaped(m.signInErrorPasskeyFailed)}</p>`);
  });

  it("a passkey that couldn't be created says so in its own words, on the offer", () => {
    const html = render(lang, { session: signedIn, step: "passkey", error: "passkey-not-created" });

    expect(html).toContain(`<p role="alert">${escaped(m.signInErrorPasskeyNotCreated)}</p>`);
    expect(html).not.toContain(escaped(m.signInErrorPasskeyFailed));
  });

  // Creating a passkey only happens from the offer; typed into another
  // step's address, its error shows nothing and takes no focus.
  it.each([
    ["the address step", {}],
    ["the code step", { pending: sent }],
  ])("passkey-not-created shows nothing on %s", (_, props) => {
    const html = render(lang, { ...props, error: "passkey-not-created" });

    expect(html).not.toContain(escaped(m.signInErrorPasskeyNotCreated));
    expect(html).not.toContain("autofocus");
    expect(html).not.toContain('aria-invalid="true"');
  });

  // A code that couldn't be sent sends the page back to the email step; typed
  // into any other state's address, it shows nothing and takes no focus.
  it.each([
    ["the code step", { pending: sent }],
    ["the signed-in page", { session: signedIn }],
    ["the passkey offer", { session: signedIn, step: "passkey" as const }],
  ])("code-not-sent shows nothing on %s", (_, props) => {
    const html = render(lang, { ...props, error: "code-not-sent" });

    expect(html).not.toContain(escaped(m.signInErrorCodeNotSent));
    expect(html).not.toContain("autofocus");
    expect(html).not.toContain('aria-invalid="true"');
  });

  // "Enviar otro código" posts the page's language, as the first code's form does.
  it("sends the page's language with another code", () => {
    const html = render(lang, { pending: sent });

    expect(html).toMatch(
      new RegExp(
        `<form[^>]*action="${actions.sendCode}"[^>]*><input type="hidden" name="lang" value="${lang}"/><input type="hidden" name="email" value="ana@example.com"/>`,
      ),
    );
  });

  it("sends next back with every form of the steps", () => {
    for (const html of [
      render(lang, { next: "/es/recipes" }),
      render(lang, { pending: sent, next: "/es/recipes" }),
    ]) {
      const forms = html.match(/<form[^>]*>/g) ?? [];
      const nextFields =
        html.match(/<input type="hidden" name="next" value="\/es\/recipes"\/>/g) ?? [];
      expect(forms.length).toBeGreaterThan(0);
      expect(nextFields).toHaveLength(forms.length);
    }
  });

  describe("signed in", () => {
    it("says who, and signs out with a form", () => {
      const html = render(lang, { session: signedIn });

      expect(html).toContain("ana@example.com");
      expect(html).toMatch(new RegExp(`<form[^>]*action="${actions.signOut}"`));
      expect(html).not.toContain(escaped(m.signInPasskeyOfferBody));
    });

    it("after signing in, offers a passkey with its explanation, and 'not now' to Mis recetas", () => {
      const html = render(lang, { session: signedIn, step: "passkey" });

      expect(html).toContain(escaped(m.signInPasskeyOfferBody));
      expect(html).toMatch(
        new RegExp(`href="/${lang}/recipes"[^>]*>${escaped(m.signInNotNow)}</a>`),
      );
    });

    // An account that has a passkey isn't offered another.
    it("offers no passkey to an account that has one", () => {
      const html = render(lang, {
        session: { ...signedIn, hasPasskey: true },
        step: "passkey",
      });

      expect(html).not.toContain(escaped(m.signInPasskeyOfferBody));
      expect(html).toContain(`<h1>${escaped(m.signInSignedInHeading)}</h1>`);
    });

    // The step's one filled button, as wide as the column; signing out stays
    // a text action.
    it("goes on to Mis recetas after a new passkey, with the step's one main button", () => {
      const html = render(lang, { session: signedIn, step: "passkey-added" });
      const button = new RegExp(
        `<a href="/${lang}/recipes" class="([^"]*)">${escaped(m.signInGoToRecipes)}</a>`,
      ).exec(html);

      expect(button?.[1]?.split(" ")).toEqual(expect.arrayContaining(["bg-main-button", "w-full"]));
      const filled = [...html.matchAll(/class="([^"]*)"/g)].filter(([, list = ""]) =>
        list.split(" ").includes("bg-main-button"),
      );
      expect(filled).toHaveLength(1);
      expect(html).toMatch(new RegExp(`>${escaped(m.signInSignOut)}</button>`));
    });

    it("says when the passkey is ready, on a centred line", () => {
      const html = render(lang, { session: signedIn, step: "passkey-added" });
      const line = new RegExp(`<p[^>]*>${escapeRegExp(escaped(m.signInPasskeyAdded))}</p>`).exec(
        html,
      )?.[0];

      expect(attribute(line ?? "", "class")?.split(" ")).toContain("text-center");
    });

    // The screen rules (DESIGN.md, section 10): one centred column, short
    // lines centred, long text from the left, one wide main button, and every
    // other action plain text.
    const classesOf = (tag: string | undefined) => attribute(tag ?? "", "class")?.split(" ") ?? [];

    it("centres the heading and the line under it, and signs out with a text action", () => {
      const html = render(lang, { session: signedIn });
      const heading = /<div[^>]*>(?=<h1>)/.exec(html)?.[0];
      const signOut = new RegExp(
        `<button[^>]*>${escapeRegExp(escaped(m.signInSignOut))}</button>`,
      ).exec(html)?.[0];

      expect(html).toMatch(/^<section class="mx-auto flex w-full max-w-sm/);
      expect(classesOf(heading)).toContain("text-center");
      expect(classesOf(signOut)).toContain("underline");
      expect(classesOf(signOut)).not.toContain("bg-chip");
    });

    // Short enough to centre (two lines at 390px), and a muted line under it
    // for whoever distrusts a passkey (docs/product.md).
    it("offers the passkey in two short centred lines, the second muted", () => {
      const html = render(lang, { session: signedIn, step: "passkey" });
      const paragraph = (text: string) =>
        new RegExp(`<p[^>]*>${escapeRegExp(escaped(text))}</p>`).exec(html)?.[0];
      const heading = /<h2[^>]*>/.exec(html)?.[0];
      const body = paragraph(m.signInPasskeyOfferBody);
      const reassurance = paragraph(m.signInPasskeyOfferReassurance);

      expect(classesOf(heading)).toContain("text-center");
      expect(classesOf(body)).toContain("text-center");
      expect(classesOf(reassurance)).toEqual(
        expect.arrayContaining(["text-center", "text-small", "text-text-muted"]),
      );
      expect(html.indexOf(reassurance ?? "<none>")).toBeGreaterThan(html.indexOf(body ?? "<none>"));
    });

    it.each([
      [
        "es",
        "Entra con la huella, la cara o el bloqueo de pantalla, sin esperar un código.",
        "La llave no sale de tu dispositivo, y el código te seguirá sirviendo.",
      ],
      [
        "en",
        "Sign in with your fingerprint, face or screen lock, without waiting for a code.",
        "The passkey never leaves your device, and the code will still work.",
      ],
    ] as const)("in %s, says it in the owner's words", (language, body, reassurance) => {
      if (language !== lang) return;
      const html = render(lang, { session: signedIn, step: "passkey" });

      expect(html).toContain(escaped(body));
      expect(html).toContain(escaped(reassurance));
    });

    it("says 'not now' as a centred text action, as tall as a touch", () => {
      const html = render(lang, { session: signedIn, step: "passkey" });
      const link = new RegExp(`<a[^>]*>${escapeRegExp(escaped(m.signInNotNow))}</a>`).exec(
        html,
      )?.[0];
      const row = new RegExp(`<div[^>]*>(?=${escapeRegExp(link ?? "<none>")})`).exec(html)?.[0];

      expect(classesOf(link)).toEqual(
        expect.arrayContaining(["underline", "font-bold", "text-accent", "min-h-touch"]),
      );
      expect(classesOf(row)).toContain("justify-center");
    });
  });

  // With the mark that a passkey was used in this browser, the page opens with
  // the passkey; the email step is one tap away, and works with no JavaScript.
  describe("passkey-first", () => {
    const form = (html: string) => /<form[^>]*method="get"[^>]*>.*?<\/form>/.exec(html)?.[0] ?? "";

    it("opens with the passkey as the one main button, and the email a tap away", () => {
      const html = render(lang, { passkeyUsed: true, next: "/es/recipes" });
      const emailLink =
        new RegExp(`<a [^>]*>${escapeRegExp(escaped(m.signInUseEmail))}</a>`).exec(html)?.[0] ?? "";

      expect(html.match(/<h1>/g)).toHaveLength(1);
      expect(html).toContain(`<h1>${m.signInHeading}</h1>`);
      expect(form(html)).toContain(escaped(m.signInWithYourPasskey));
      expect(html).not.toContain('name="email"');
      expect(attribute(emailLink, "href")).toBe(
        `/${lang}/sign-in?step=email&amp;next=%2Fes%2Frecipes`,
      );
      expect(html).not.toContain(escaped(m.signInInvitedOnly));
    });

    // Outside the form: with no JavaScript the button goes to the email
    // step, whose address would drop the tick.
    // A box that changes what a main button does comes before it, as on the
    // email step; outside its form, or with no JavaScript the email step's
    // address would get the tick and drop it.
    it("asks to keep the session once, before the button and outside its form", () => {
      const html = render(lang, { passkeyUsed: true });
      const boxes = inputs(html).filter((tag) => attribute(tag, "name") === "remember");

      expect(boxes).toHaveLength(1);
      expect(form(html)).not.toContain('name="remember"');
      expect(html.indexOf('name="remember"')).toBeLessThan(html.search(/<form[^>]*method="get"/));
    });

    // A second way in comes after the "o" divider, as the passkey does on
    // the email step: heading, box, main button, divider, the email, privacy.
    it("puts the email after the button and the divider", () => {
      const html = render(lang, { passkeyUsed: true });
      const divider = /<div aria-hidden="true"[^>]*>.*?<\/div>/.exec(html);
      const email = html.indexOf(`>${escaped(m.signInUseEmail)}<`);

      expect(divider?.[0]).toContain(`>${m.signInOr}<`);
      expect(divider?.index).toBeGreaterThan(html.indexOf("</form>"));
      expect(email).toBeGreaterThan(divider?.index ?? Number.POSITIVE_INFINITY);
      expect(html.indexOf(`>${m.signInPrivacy}<`)).toBeGreaterThan(email);
    });

    it("says a failed passkey under the button", () => {
      const html = render(lang, { passkeyUsed: true, error: "passkey-failed" });

      expect(html).toContain(`<p role="alert">${escaped(m.signInErrorPasskeyFailed)}</p>`);
      expect(html.indexOf('role="alert"')).toBeGreaterThan(html.indexOf("</form>"));
    });

    it.each([
      ["the email asked for", { step: "email" as const }],
      ["an address being signed in with", { pending: { email: "ana@" } }],
      ["a code sent", { pending: sent }],
    ])("gives way to the email step with %s", (_, props) => {
      const html = render(lang, { passkeyUsed: true, ...props });

      expect(html).not.toContain(escaped(m.signInWithYourPasskey));
      expect(html).toMatch(/name="(email|code)"/);
    });

    it("isn't there without the mark", () => {
      const html = render(lang);

      expect(html).not.toContain(escaped(m.signInWithYourPasskey));
      expect(html).toContain('name="email"');
    });
  });

  // From the moment an action starts until the next page: the step can't be
  // pressed or typed in, the button that carries the words says them, and a
  // screen reader hears them from a status line outside the inert step.
  describe("working", () => {
    const working = (state: Working, props: Parameters<typeof render>[1] = {}) =>
      renderToString(
        <WorkingContext.Provider value={{ working: state, dispatch: () => {} }}>
          <SignInViewFor lang={lang} {...props} />
        </WorkingContext.Provider>,
      );
    // The button whose working words are these; its resting words stay in
    // it, invisible, so it keeps its width (pieces.test.tsx).
    const button = (html: string, label: string) =>
      (html.match(/<button[^>]*>.*?<\/button>/g) ?? []).find((tag) =>
        tag.includes(`>${escaped(label)}<`),
      ) ?? "";
    const restsInvisible = (tag: string, idle: string) =>
      tag.includes(`<span class="invisible">${escaped(idle)}</span>`);
    const section = (html: string) => /<section[^>]*>/.exec(html)?.[0] ?? "";

    it("nothing on the step can be pressed, and the field can't be typed in", () => {
      const html = working({ label: m.workingSending, on: actions.sendCode });
      const email = inputs(html).find((tag) => attribute(tag, "name") === "email") ?? "";

      expect(section(html)).toMatch(/\sinert=""/);
      expect(section(html)).toContain('aria-busy="true"');
      expect(email).toMatch(/\sreadOnly=""/i);
    });

    it("the button that started it says what is happening", () => {
      const html = working({ label: m.workingSending, on: actions.sendCode });

      const tag = button(html, m.workingSending);

      expect(tag).toContain('aria-busy="true"');
      expect(restsInvisible(tag, m.signInSendCode)).toBe(true);
    });

    // Passkey autofill: the browser started it, so the step's main button
    // carries the words.
    it("with no button pressed, the step's main button says it", () => {
      const html = working({ label: m.workingSigningIn, on: "main" });

      expect(button(html, m.workingSigningIn)).toContain("w-full");
    });

    it.each([
      [
        "the code step's own button",
        { pending: sent },
        actions.signIn,
        "workingSigningIn",
        "signInEnter",
      ],
      [
        "sending another code",
        { pending: sent },
        actions.sendCode,
        "workingSending",
        "signInResend",
      ],
      [
        "another address",
        { pending: sent },
        actions.changeAddress,
        "workingMoment",
        "signInChangeAddress",
      ],
      ["signing out", { session: signedIn }, actions.signOut, "workingSigningOut", "signInSignOut"],
    ] as const)("on %s, that button says it", (_, props, on, label, idle) => {
      const html = working({ label: m[label], on }, props);

      const tag = button(html, m[label]);

      expect(tag).toContain('aria-busy="true"');
      expect(restsInvisible(tag, m[idle])).toBe(true);
    });

    it("a screen reader hears the same words, from outside the inert step", () => {
      const html = working({ label: m.workingSigningIn, on: "main" });
      const status = /<p role="status"[^>]*>([^<]*)<\/p>/.exec(html);

      expect(status?.[1]).toBe(escaped(m.workingSigningIn));
      expect(html.indexOf('role="status"')).toBeGreaterThan(html.lastIndexOf("</section>"));
    });

    it("isn't there when nothing is working", () => {
      const html = render(lang);

      expect(section(html)).not.toContain("inert");
      expect(html).not.toContain("aria-busy");
      expect(/<p role="status"[^>]*>([^<]*)<\/p>/.exec(html)?.[1]).toBe("");
    });
  });

  describe("the privacy link", () => {
    it.each([
      ["the address step", {}],
      ["the code step", { pending: sent }],
      ["the signed-in page", { session: signedIn }],
      ["the passkey offer", { session: signedIn, step: "passkey" as const }],
      ["passkey-first", { passkeyUsed: true }],
    ])("ends the column on %s, small and centred", (_, props) => {
      const html = render(lang, props);
      const links = html.match(/<a [^>]*>[^<]*<\/a>/g) ?? [];
      const last = links.at(-1) ?? "";

      expect(attribute(last, "href")).toBe(`/${lang}/privacy`);
      expect(last).toContain(`>${m.signInPrivacy}</a>`);
      expect(attribute(last, "class")?.split(" ")).toEqual(
        expect.arrayContaining(["text-small", "self-center"]),
      );
      // Only closing tags after it: nothing else follows in the column. The
      // working state's status line sits after the column, outside it.
      const column = html.slice(0, html.lastIndexOf("</section>") + "</section>".length);
      expect(column.slice(column.lastIndexOf(last) + last.length)).toMatch(/^(<\/[a-z]+>)*$/);
    });
  });

  it("takes every value from the tokens", () => {
    const html = [
      render(lang),
      render(lang, { pending: sent, error: "wrong-code" }),
      render(lang, { session: signedIn, step: "passkey" }),
    ].join("");
    const classes = [...html.matchAll(/class="([^"]*)"/g)].flatMap(([, list = ""]) =>
      list.split(/\s+/),
    );

    expect(classes.filter((name) => /[[(]/.test(name))).toEqual([]);
    expect(classes.filter((name) => /(^|:)(duration|delay)-\d/.test(name))).toEqual([]);
    expect(html).not.toContain("style=");
  });
});
