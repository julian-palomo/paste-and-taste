import type { ReactNode } from "react";
import { renderToString } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { Button } from "../src/pieces/button.tsx";
import { Checkbox } from "../src/pieces/checkbox.tsx";
import { TextField } from "../src/pieces/text-field.tsx";

const escapeRegExp = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

// The <input> tag in the markup, and one of its attributes.
function inputTag(html: string): string {
  const tag = /<input[^>]*>/.exec(html)?.[0];
  if (!tag) throw new Error("no <input> in the markup");
  return tag;
}
function attribute(tag: string, name: string): string | undefined {
  return new RegExp(`\\s${name}="([^"]*)"`).exec(tag)?.[1];
}

// The text of the element with this id, as a screen reader reads it out.
function textOf(html: string, id: string): string | undefined {
  return new RegExp(`id="${escapeRegExp(id)}"[^>]*>([^<]*)<`).exec(html)?.[1];
}

describe("TextField", () => {
  it("ties its error to the field, so a screen reader announces it with the field", () => {
    const html = renderToString(
      <TextField label="Email address" name="email" type="email" error="Write a valid address." />,
    );
    const input = inputTag(html);

    expect(attribute(input, "aria-invalid")).toBe("true");
    const described = attribute(input, "aria-describedby")?.split(" ") ?? [];
    expect(described.map((id) => textOf(html, id))).toEqual(["Write a valid address."]);
  });

  // An id from outside the field, such as a notice above it, is read first.
  it("names an outside description first, then the hint", () => {
    const html = renderToString(
      <>
        <p id="notice">Another code went out.</p>
        <TextField label="Code" name="code" type="text" hint="Six digits." describedBy="notice" />
      </>,
    );
    const described = attribute(inputTag(html), "aria-describedby")?.split(" ") ?? [];

    expect(described.map((id) => textOf(html, id))).toEqual([
      "Another code went out.",
      "Six digits.",
    ]);
  });

  it("names the hint first and the error after it", () => {
    const html = renderToString(
      <TextField
        label="Email address"
        name="email"
        type="email"
        hint="We send a code to it."
        error="Write a valid address."
      />,
    );
    const described = attribute(inputTag(html), "aria-describedby")?.split(" ") ?? [];

    expect(described.map((id) => textOf(html, id))).toEqual([
      "We send a code to it.",
      "Write a valid address.",
    ]);
  });

  it("without an error, is not invalid and describes itself with its hint only", () => {
    const html = renderToString(
      <TextField label="Code" name="code" type="text" hint="The six digits." />,
    );
    const input = inputTag(html);

    expect(attribute(input, "aria-invalid")).toBeUndefined();
    const described = attribute(input, "aria-describedby")?.split(" ") ?? [];
    expect(described.map((id) => textOf(html, id))).toEqual(["The six digits."]);
  });

  it("takes the focus when asked, in the server's HTML, so it holds with no JavaScript", () => {
    const html = renderToString(
      <TextField label="Code" name="code" type="text" error="Wrong code." autoFocus />,
    );

    expect(attribute(inputTag(html), "autofocus")).toBe("");
  });

  it("is not focused unless asked", () => {
    const html = renderToString(<TextField label="Code" name="code" type="text" />);

    expect(attribute(inputTag(html), "autofocus")).toBeUndefined();
  });

  it("limits its length when asked", () => {
    const html = renderToString(<TextField label="Code" name="code" type="text" maxLength={6} />);

    // /i: React writes the JSX spelling, maxLength; HTML attribute names ignore case.
    expect(inputTag(html)).toMatch(/\smaxlength="6"/i);
  });

  // The label sits inside the field (DESIGN.md, section 10), in the same box,
  // a group named field, so CSS can move it by the input's state (Tailwind's
  // group-has-*/field) and no group around the field can;
  // the placeholder is a single space, which shows nothing and lets CSS tell
  // an empty field (:placeholder-shown).
  it("has a visible label tied to the field, after it, and a placeholder that is a space", () => {
    const html = renderToString(<TextField label="Code" name="code" type="text" />);
    const input = inputTag(html);
    const id = attribute(input, "id") ?? "";

    expect(id).not.toBe("");
    expect(html).toMatch(
      new RegExp(
        `${escapeRegExp(input)}<label[^>]*for="${escapeRegExp(id)}"[^>]*><span[^>]*>Code</span></label>`,
      ),
    );
    expect(attribute(input, "placeholder")).toBe(" ");
    expect(html).toMatch(/<div class="group\/field relative[\s"]/);
    expect(attribute(input, "aria-describedby")).toBeUndefined();
  });

  // Floated with CSS alone: the label's text is floated unless the field is
  // empty (:placeholder-shown), and floated again while the field has the
  // focus or is filled by the browser. A field with a value, the server's
  // too, renders floated from the first paint.
  it("with a value, renders it with the rule that floats its label", () => {
    const html = renderToString(
      <TextField label="Email" name="email" type="email" defaultValue="cook@example.invalid" />,
    );
    const text = /<label[^>]*><span class="([^"]*)"/.exec(html)?.[1]?.split(" ") ?? [];

    expect(attribute(inputTag(html), "value")).toBe("cook@example.invalid");
    expect(attribute(inputTag(html), "placeholder")).toBe(" ");
    expect(text).toContain("text-label");
    expect(text).toContain("group-has-placeholder-shown/field:text-body");
    expect(text).toContain("group-has-autofill/field:text-label");
    expect(text).toContain("group-has-focus/field:text-label");
  });

  // Empty, the label rests in the middle of the field, its text where what is
  // typed starts: the field's 2 px border and padding, less the text's own
  // 4 px (px-1). Too long, it ends in an ellipsis.
  it("rests in the middle of an empty field, lined up with the text, and truncates", () => {
    const label = (html: string) => /<label[^>]*class="([^"]*)"/.exec(html)?.[1]?.split(" ") ?? [];
    const text = (html: string) =>
      /<label[^>]*><span class="([^"]*)"/.exec(html)?.[1]?.split(" ") ?? [];
    const field = renderToString(<TextField label="Email" name="email" type="email" />);
    const inRow = renderToString(
      <TextField label="Unidad" name="unit" type="text" row={{ legend: "row-0" }} />,
    );

    expect(label(field)).toContain("group-has-placeholder-shown/field:top-1/2");
    expect(label(field)).toContain("inset-x-4.5");
    expect(inputTag(field)).toMatch(/\spx-5[\s"]/);
    expect(label(inRow)).toContain("inset-x-2.5");
    expect(inputTag(inRow)).toMatch(/\spx-3[\s"]/);
    expect(text(field)).toContain("px-1");
    expect(text(field)).toContain("truncate");
  });

  // The floated label cuts the border with a background half the page's and
  // half the field's colour; on a card (`raised`), half the card's, so no
  // patch of the page's colour shows over it.
  it("on a card, cuts its border with the card's colour", () => {
    const text = (html: string) =>
      /<label[^>]*><span class="([^"]*)"/.exec(html)?.[1]?.split(" ") ?? [];
    const onPage = text(renderToString(<TextField label="Unidad" name="unit" type="text" />));
    const onCard = text(
      renderToString(<TextField label="Unidad" name="unit" type="text" raised />),
    );

    expect(onPage).toContain("from-surface");
    expect(onCard).toContain("from-surface-raised");
    expect(onCard).not.toContain("from-surface");
  });

  // Floated by the focus or the browser's fill, the label takes back its
  // floated colour, not only its size: text, red with an error, muted while
  // the field can't be typed in. Otherwise an empty focused field shows it
  // muted, and it changes colour at the first letter.
  it("takes its floated colour back on the focus and the browser's fill", () => {
    const text = (html: string) =>
      /<label[^>]*><span class="([^"]*)"/.exec(html)?.[1]?.split(" ") ?? [];
    const cases = [
      [<TextField key="a" label="Email" name="email" type="email" />, "text-text"],
      [
        <TextField
          key="b"
          label="Email"
          name="email"
          type="email"
          error="Write a valid address."
        />,
        "text-danger",
      ],
      [<TextField key="c" label="Email" name="email" type="email" readOnly />, "text-text-muted"],
    ] as const;

    for (const [field, colour] of cases) {
      const classes = text(renderToString(field));
      expect(classes).toContain(colour);
      expect(classes).toContain(`group-has-focus/field:${colour}`);
      expect(classes).toContain(`group-has-autofill/field:${colour}`);
    }
  });
});

// A browser sends a form's ticked checkbox as name=value and leaves out an
// unticked or disabled one, with or without JavaScript, so long as the
// checkbox is a native <input type="checkbox"> inside the form.
describe("TextField's suffix and row", () => {
  // A unit written inside the field, after what is typed, and read out with it.
  it("shows a suffix inside the field, tied to it", () => {
    const html = renderToString(
      <TextField label="Tiempo" name="time" type="text" inputMode="numeric" suffix="min" />,
    );
    const input = inputTag(html);
    const described = attribute(input, "aria-describedby")?.split(" ") ?? [];

    expect(described.map((id) => textOf(html, id))).toEqual(["min"]);
    expect(input).toMatch(/\sinputmode="numeric"/i);
  });

  // A half-width field has no room for its resting label and its unit side
  // by side ("Raciones" and "personas"), so the unit shows once the label
  // floats: the field has the focus, holds text, or is filled by the browser.
  // Hidden, it is still read out with the field through aria-describedby.
  it("shows its suffix only once the label floats", () => {
    const html = renderToString(
      <TextField label="Raciones" name="servings" type="text" suffix="personas" />,
    );
    const suffix = /<span id="[^"]*-suffix" class="([^"]*)"/.exec(html)?.[1]?.split(" ") ?? [];

    expect(suffix).toContain("group-has-placeholder-shown/field:invisible");
    expect(suffix).toContain("group-has-autofill/field:visible");
    expect(suffix).toContain("group-has-focus/field:visible");
  });

  // A field in a row of a fieldset keeps its own label inside, and is named
  // by it and then the row's legend, so each row's fields differ in a screen
  // reader's list ("Unidad Ingrediente 1").
  it("in a row, is named by its own label and then the row's legend", () => {
    const html = renderToString(
      <TextField label="Unidad" name="ingredient-unit-0" type="text" row={{ legend: "row-0" }} />,
    );
    const labelId = /<label[^>]*id="([^"]*)"/.exec(html)?.[1] ?? "";

    expect(labelId).not.toBe("");
    expect(html).toMatch(new RegExp(`id="${labelId}"[^>]*><span[^>]*>Unidad</span>`));
    expect(attribute(inputTag(html), "aria-labelledby")).toBe(`${labelId} row-0`);
  });
});

describe("Checkbox", () => {
  const inForm = (checkbox: ReactNode) => renderToString(<form method="get">{checkbox}</form>);

  it("is a native checkbox with its name and value, inside its label, in the form", () => {
    const html = inForm(<Checkbox label="Keep me signed in" name="remember" value="yes" />);
    const input = inputTag(html);

    expect(html).toMatch(
      /^<form method="get"><label[^>]*>.*<input[^>]*>.*Keep me signed in.*<\/label><\/form>$/,
    );
    expect(attribute(input, "type")).toBe("checkbox");
    expect(attribute(input, "name")).toBe("remember");
    expect(attribute(input, "value")).toBe("yes");
    expect(attribute(input, "checked")).toBeUndefined();
    expect(attribute(input, "disabled")).toBeUndefined();
    expect(html).not.toMatch(/role=|<script|onclick/i);
  });

  it("is ticked when asked, as the browser reads it with no script", () => {
    const html = inForm(<Checkbox label="Keep me signed in" name="remember" defaultChecked />);

    expect(attribute(inputTag(html), "checked")).toBe("");
  });

  // With forced colours (Windows high contrast) the drawn box loses its fill
  // and the tick keeps its own colour, so a ticked box can look unticked:
  // there the browser draws its own checkbox in the system's colours instead.
  it("hands over to the browser's own checkbox with forced colours", () => {
    const html = renderToString(<Checkbox label="Keep me signed in" name="remember" />);
    const classes = (tag: string) => attribute(tag, "class")?.split(/\s+/) ?? [];
    const svg = /<svg[^>]*>/.exec(html)?.[0] ?? "";

    expect(classes(inputTag(html))).toContain("forced-colors:appearance-auto");
    expect(classes(svg)).toContain("forced-colors:hidden");
  });

  it("is disabled as a form control, so the browser leaves it out", () => {
    const html = inForm(<Checkbox label="Keep me signed in" name="remember" disabled />);

    expect(attribute(inputTag(html), "disabled")).toBe("");
  });
});

describe("Button", () => {
  // A row's menu in the recipe form is made of these: each item a menuitem,
  // one of them in the tab order at a time, moved by the arrows.
  it("passes a menu item's role and tab order to the button", () => {
    const html = renderToString(
      <Button kind="text" type="button" role="menuitem" tabIndex={-1} onKeyDown={() => {}}>
        Subir
      </Button>,
    );

    expect(html).toMatch(/<button[^>]*\srole="menuitem"/);
    expect(html).toMatch(/<button[^>]*\stabindex="-1"/i);
  });

  it.each(["submit", "button"] as const)("is a native button of type %s", (type) => {
    const html = renderToString(
      <Button kind="main" type={type}>
        Continue
      </Button>,
    );

    expect(html).toMatch(new RegExp(`^<button type="${type}"[^>]*>Continue</button>$`));
  });

  // The main button has a role of its own; accent stays the colour of links.
  it("of kind main is filled from the main button's tokens, not the accent", () => {
    const html = renderToString(
      <Button kind="main" type="submit">
        Sign in
      </Button>,
    );
    const classes = /class="([^"]*)"/.exec(html)?.[1]?.split(" ") ?? [];

    expect(classes).toEqual(
      expect.arrayContaining([
        "bg-main-button",
        "text-on-main-button",
        "enabled:not-aria-disabled:hover:bg-main-button-hover",
      ]),
    );
    for (const old of ["bg-accent", "text-on-accent", "enabled:not-aria-disabled:hover:bg-text"]) {
      expect(classes).not.toContain(old);
    }
  });

  // The one filled red action of a page, such as deleting the account.
  it("of kind danger is filled from the danger button's tokens", () => {
    const html = renderToString(
      <Button kind="danger" type="submit">
        Delete account
      </Button>,
    );
    const classes = /class="([^"]*)"/.exec(html)?.[1]?.split(" ") ?? [];

    expect(classes).toEqual(
      expect.arrayContaining([
        "bg-danger-button",
        "text-on-danger-button",
        "enabled:not-aria-disabled:hover:bg-danger-button-hover",
      ]),
    );
  });

  // A link that looks like the button: it goes to a page, so it works with no
  // JavaScript, and a link is never disabled, so its hover needs no `enabled:`.
  it("with href is a link with the same look, and no type", () => {
    const html = renderToString(
      <Button kind="danger" href="/en/account/delete">
        Delete account
      </Button>,
    );
    const classes = /class="([^"]*)"/.exec(html)?.[1]?.split(" ") ?? [];

    expect(html).toMatch(/^<a href="\/en\/account\/delete"[^>]*>Delete account<\/a>$/);
    expect(html).not.toMatch(/\stype=/);
    expect(classes).toEqual(
      expect.arrayContaining([
        "h-control",
        "rounded-control",
        "bg-danger-button",
        "text-on-danger-button",
        "hover:bg-danger-button-hover",
        "cursor-pointer",
      ]),
    );
    expect(classes.filter((c) => /^(enabled|disabled):/.test(c))).toEqual([]);
  });

  // A destructive action written as text, such as deleting a recipe: the
  // text action's shape in the danger colour.
  it("of kind danger-text is a text action in the danger colour", () => {
    const html = renderToString(
      <Button kind="danger-text" href="/en/recipes/1/delete">
        Delete recipe
      </Button>,
    );
    const classes = /class="([^"]*)"/.exec(html)?.[1]?.split(" ") ?? [];

    expect(classes).toEqual(
      expect.arrayContaining(["min-h-touch", "underline", "text-danger", "font-bold"]),
    );
    expect(classes).not.toContain("text-accent");
    expect(classes.filter((c) => /^(hover:)?bg-|^border(-|$)/.test(c))).toEqual([]);
  });

  // A button fixed inside a floating bar takes the bar's height and fills
  // what the bar has left (DESIGN.md, section 5); every other keeps 54 px.
  it("of size bar is 48 px tall and fills the rest of its bar", () => {
    const html = renderToString(
      <Button kind="main" type="submit" size="bar">
        Save recipe
      </Button>,
    );
    const classes = /class="([^"]*)"/.exec(html)?.[1]?.split(" ") ?? [];

    expect(classes).toEqual(expect.arrayContaining(["h-touch", "flex-1", "min-w-0"]));
    expect(classes).not.toContain("h-control");
    expect(classes).not.toContain("w-full");
  });

  it("is disabled as a form control", () => {
    const html = renderToString(
      <Button kind="secondary" type="button" disabled>
        Back
      </Button>,
    );

    expect(html).toMatch(/^<button[^>]*\sdisabled=""[^>]*>Back<\/button>$/);
  });

  // A text button: an action beside the main one, with no fill and no border,
  // still a touch target and still a button.
  it("of kind text has no fill or border, is underlined, and is at least a touch target tall", () => {
    const html = renderToString(
      <Button kind="text" type="submit">
        Send another code
      </Button>,
    );
    const classes = /class="([^"]*)"/.exec(html)?.[1]?.split(" ") ?? [];

    expect(html).toMatch(/^<button type="submit"/);
    expect(classes).toEqual(
      expect.arrayContaining(["min-h-touch", "underline", "text-accent", "font-bold"]),
    );
    expect(
      classes.filter((c) => /^(enabled:not-aria-disabled:hover:)?bg-|^border(-|$)/.test(c)),
    ).toEqual([]);
  });

  it("is as wide as its column when wide", () => {
    const wide = renderToString(
      <Button kind="main" type="submit" wide>
        Sign in
      </Button>,
    );
    const narrow = renderToString(
      <Button kind="main" type="submit">
        Sign in
      </Button>,
    );

    expect(/class="([^"]*)"/.exec(wide)?.[1]?.split(" ")).toContain("w-full");
    expect(/class="([^"]*)"/.exec(narrow)?.[1]?.split(" ")).not.toContain("w-full");
  });

  // Tailwind 4's base styles give a button the default arrow; a button that
  // can be pressed shows the hand, as a link and the checkbox do.
  it.each(["main", "secondary"] as const)(
    "shows the hand cursor while it can be pressed (%s)",
    (kind) => {
      const html = renderToString(
        <Button kind={kind} type="button">
          Continue
        </Button>,
      );
      const classes = /class="([^"]*)"/.exec(html)?.[1]?.split(" ") ?? [];

      expect(classes).toContain("enabled:not-aria-disabled:cursor-pointer");
      expect(classes).toContain("disabled:cursor-not-allowed");
    },
  );
});

// The working state of an action that waits on the server: the button keeps
// its place and fill and says what is happening, and isn't disabled, which
// would turn it dashed.
// The working state of an action that waits on the server: the button keeps
// its place and fill and isn't disabled, which would turn it dashed. Its
// resting words stay in the flow, invisible, so it is as wide as at rest; the
// working words sit over them, centred, and the spinner hangs off their end,
// taking no room. It shows after a second, turns, and under reduced motion is
// hidden: the words alone.
describe("Button working", () => {
  const busy = renderToString(
    <Button kind="main" type="submit" busy="Entrando…">
      Entrar
    </Button>,
  );
  const classesOf = (html: string, pattern: RegExp) => pattern.exec(html)?.[1]?.split(" ") ?? [];

  it("says what is happening, is busy, and stays enabled", () => {
    expect(busy).toMatch(/^<button[^>]*aria-busy="true"/);
    expect(busy).not.toMatch(/\sdisabled=""/);
    expect(busy).toContain(">Entrando…<");
  });

  it("keeps its resting words in the flow, invisible, so its width doesn't change", () => {
    expect(classesOf(busy, /<span class="([^"]*)">Entrar<\/span>/)).toContain("invisible");
  });

  it("lays the working words over them, centred, taking no room", () => {
    const overlay = classesOf(busy, /<span class="([^"]*)"><span[^>]*>Entrando…/);

    expect(overlay).toEqual(expect.arrayContaining(["absolute", "inset-0", "justify-center"]));
  });

  it("hangs the spinner off the end of the words, for the eye only", () => {
    const slot =
      /<span aria-hidden="true" class="([^"]*)"><span class="([^"]*)"><\/span><\/span>/.exec(busy);

    expect(slot?.[1]?.split(" ")).toEqual(
      expect.arrayContaining([
        "absolute",
        "left-full",
        "ms-spinner-gap",
        "animate-appear-late",
        "motion-reduce:invisible",
      ]),
    );
    expect(slot?.[2]?.split(" ")).toEqual(expect.arrayContaining(["spinner", "animate-turn"]));
  });

  it("at rest, is exactly today's button: its words and nothing else", () => {
    const html = renderToString(
      <Button kind="main" type="submit">
        Entrar
      </Button>,
    );

    expect(html).not.toContain("aria-busy");
    expect(html).toMatch(/^<button[^>]*>Entrar<\/button>$/);
  });
});

// A button that waits for something typed first: aria-disabled, still
// focusable and pressable, with the disabled look, and no hover fill.
describe("Button waiting", () => {
  const html = renderToString(
    <Button kind="main" type="submit" waiting>
      Entrar
    </Button>,
  );

  it("is aria-disabled, not disabled", () => {
    expect(html).toMatch(/^<button[^>]*aria-disabled="true"/);
    expect(html).not.toMatch(/\sdisabled=""/);
  });

  it("looks disabled, and loses its hover fill", () => {
    const classes = /\sclass="([^"]*)"/.exec(html)?.[1]?.split(" ") ?? [];

    expect(classes).toEqual(
      expect.arrayContaining([
        "aria-disabled:border-dashed",
        "aria-disabled:bg-transparent",
        "aria-disabled:text-text-muted",
        "aria-disabled:cursor-not-allowed",
      ]),
    );
    expect(classes.filter((name) => name.includes("hover:bg-"))).toEqual([
      "enabled:not-aria-disabled:hover:bg-main-button-hover",
    ]);
  });
});

// A field's error (DESIGN.md, section 10): centred under the field, on one
// line or on two. The label stays at the left.
describe("TextField error", () => {
  const html = renderToString(
    <TextField label="Code" name="code" type="text" error="Type the 6 digits of the code." />,
  );

  it("is centred, on one line or on two", () => {
    const error = /<p id="[^"]*-error" class="([^"]*)"/.exec(html)?.[1]?.split(" ") ?? [];

    expect(error).toContain("text-center");
    expect(error).not.toContain("text-left");
  });

  it("keeps the label at the left", () => {
    const label = /<label[^>]*class="([^"]*)"/.exec(html)?.[1]?.split(" ") ?? [];

    expect(label).not.toContain("text-center");
    expect(label).not.toContain("mx-auto");
  });
});

// A field whose content is a short code of a fixed length shows it centred
// and a little spaced; every other field reads from the left (DESIGN.md,
// section 10). Its label stays at the left either way.
describe("TextField short code", () => {
  const input = (html: string) => /<input[^>]*class="([^"]*)"/.exec(html)?.[1]?.split(" ") ?? [];

  it("centres its content and spaces it a little", () => {
    const html = renderToString(<TextField label="Code" name="code" type="text" shortCode />);

    expect(input(html)).toEqual(expect.arrayContaining(["text-center", "tracking-code"]));
  });

  it("reads from the left otherwise", () => {
    const html = renderToString(<TextField label="Email" name="email" type="email" />);

    expect(input(html)).not.toContain("text-center");
    expect(input(html)).not.toContain("tracking-code");
  });
});

describe("TextField read-only", () => {
  it("can't be typed in while its step is working", () => {
    const html = renderToString(<TextField label="Email" name="email" type="email" readOnly />);

    expect(html).toMatch(/<input[^>]*readOnly=""/i);
  });
});
