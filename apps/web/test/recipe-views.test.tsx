import type { ReactNode } from "react";
import { renderToString } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { pageHead } from "../src/head.ts";
import { type Language, messagesFor } from "../src/i18n/i18n.ts";
import { type Working, WorkingContext } from "../src/pieces/working.tsx";
import { RecipeDeleteView } from "../src/recipes/recipe-delete-view.tsx";
import { readRecipeForm } from "../src/recipes/recipe-form.ts";
import { RecipeFormView } from "../src/recipes/recipe-form-view.tsx";
import { RecipeListView } from "../src/recipes/recipe-list-view.tsx";
import { RecipeView } from "../src/recipes/recipe-view.tsx";
import { searchServings, servingsShown } from "../src/recipes/scale.ts";

const ID = "7c0c1f9e-2d0a-4e5b-9f1a-0b2c3d4e5f60";
const DELETE = "/_serverFn/delete-recipe";
const recipe = {
  id: ID,
  title: "Tortilla de patatas",
  language: "es",
  servings: 4,
  time: 40,
  ingredients: [
    { quantity: "500", unit: "g", name: "patatas" },
    { quantity: "4", unit: null, name: "huevos" },
  ],
  steps: ["Pela y corta las patatas.", "Cuaja la tortilla."],
  source: "https://example.com/tortilla",
  icon: "plate" as const,
  iconChosen: false,
  createdAt: "2026-11-25T10:00:00.000Z",
  updatedAt: "2026-11-25T11:00:00.000Z",
};

// Text as renderToString writes it.
const escaped = (text: string) => text.replaceAll("&", "&amp;").replaceAll("'", "&#x27;");
const inputs = (html: string) => [...html.matchAll(/<(input|textarea)[^>]*>/g)].map(([tag]) => tag);
const attribute = (tag: string, name: string) =>
  new RegExp(`\\s${name}="([^"]*)"`, "i").exec(tag)?.[1];
const escapeRegExp = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const textOf = (html: string, id: string) =>
  new RegExp(`id="${escapeRegExp(id)}"[^>]*>([^<]*)<`).exec(html)?.[1];

// A view as it renders once its action has started: the working state.
const whileWorking = (working: Working, node: ReactNode) =>
  renderToString(
    <WorkingContext.Provider value={{ working, dispatch: () => {} }}>
      {node}
    </WorkingContext.Provider>,
  );
// The button whose working words are these.
const busyButton = (html: string, label: string) =>
  (html.match(/<button[^>]*>.*?<\/button>/g) ?? []).find((tag) =>
    tag.includes(`>${escaped(label)}<`),
  ) ?? "";

describe.each(["en", "es"] as const)("in %s", (lang: Language) => {
  const m = messagesFor(lang);

  describe("the list", () => {
    const list = renderToString(
      <RecipeListView
        lang={lang}
        messages={m}
        state={{
          kind: "ok",
          recipes: [
            { id: "b", title: "Gazpacho", language: "es", icon: "tomato" },
            { id: "a", title: "Hummus", language: "en", icon: "bean" },
          ],
        }}
      />,
    );
    // <li>, never <link>: React writes a preload link for each image.
    const rows = [...list.matchAll(/<li(?:\s[^>]*)?>(.*?)<\/li>/g)].map(([row]) => row);
    // A link's name is its text: the image's alt is empty and the chevron hidden.
    const nameOf = (row: string) =>
      row
        .replace(/<[^>]*aria-hidden="true"[^>]*>[^<]*<\/[^>]+>/g, "")
        .replace(/<[^>]+>/g, "")
        .trim();

    it("has its heading, and each recipe as a row linking to it, in the order given", () => {
      expect(list).toContain(`<h1>${escaped(m.recipesHeading)}</h1>`);
      expect(rows).toHaveLength(2);
      expect(rows[0]).toMatch(new RegExp(`href="/${lang}/recipes/b"`));
      expect(rows[1]).toMatch(new RegExp(`href="/${lang}/recipes/a"`));
    });

    it("draws each recipe's icon on its own tile, hidden from screen readers", () => {
      expect(rows[0]).toMatch(/<img[^>]*src="[^"]*tomato[^"]*"[^>]*alt=""/);
      expect(rows[0]).toContain("bg-tile-green");
      expect(rows[1]).toMatch(/<img[^>]*src="[^"]*bean[^"]*"[^>]*alt=""/);
      expect(rows[1]).toContain("bg-tile-green");
    });

    it("names each link by its title alone, in the recipe's own language", () => {
      expect(rows.map(nameOf)).toEqual(["Gazpacho", "Hummus"]);
      expect(rows[1]).toMatch(/<span lang="en"[^>]*>Hummus<\/span>/);
    });

    // "Añadir" is in the bottom navigation now.
    it("has no add link above a list that has recipes", () => {
      expect(list).not.toMatch(new RegExp(`href="/${lang}/recipes/new"`));
      expect(list).not.toContain(escaped(m.recipesEmpty));
    });

    it("when empty, shows three drawings, its line and the main button to add the first", () => {
      const html = renderToString(
        <RecipeListView lang={lang} messages={m} state={{ kind: "ok", recipes: [] }} />,
      );

      expect(html.match(/<img[^>]*alt=""/g)).toHaveLength(3);
      expect(html).toContain(escaped(m.recipesEmpty));
      expect(html).toMatch(
        new RegExp(
          `<a href="/${lang}/recipes/new"[^>]*bg-main-button[^>]*>${escaped(m.recipesAdd)}</a>`,
        ),
      );
    });

    it.each([
      ["unreachable", "recipesUnreachable"],
      ["api-error", "recipesApiError"],
    ] as const)("when the API is %s, says so in its own words", (kind, key) => {
      const html = renderToString(<RecipeListView lang={lang} messages={m} state={{ kind }} />);

      expect(html).toContain(`<p role="alert">${escaped(m[key])}</p>`);
    });
  });

  // A recipe for 4, shown for another number (issue #162): the number comes
  // from ?servings=, read by searchServings and checked by servingsShown.
  describe("a recipe for another number of servings", () => {
    const shown = (search: unknown, own: number | null = 4) =>
      servingsShown(searchServings(search), own);
    const page = (
      servings: number | null,
      of: Omit<typeof recipe, "servings" | "time"> & {
        servings: number | null;
        time: number | null;
      } = recipe,
    ) =>
      renderToString(
        <RecipeView
          lang={lang}
          messages={m}
          recipe={of}
          servings={servings}
          deleteAction={DELETE}
        />,
      );
    const handful = {
      ...recipe,
      ingredients: [...recipe.ingredients, { quantity: "un puñado", unit: null, name: "perejil" }],
    };
    const back = (n: number) =>
      escaped(n === 1 ? m.recipeServingsBackOne : m.recipeServingsBack.replace("{n}", String(n)));
    // A control's opening tag, found by its name for a screen reader.
    const control = (html: string, name: string) =>
      new RegExp(
        `(<(?:a|span)[^>]*>)<span aria-hidden="true">[^<]*</span><span class="sr-only">${escapeRegExp(escaped(name))}</span>`,
      ).exec(html)?.[1] ?? "";
    const path = `/${lang}/recipes/${ID}`;

    it("at ?servings=6 shows the scaled quantities, the way back and the muted line", () => {
      const html = page(shown(6), handful);

      expect(html).toContain("<strong>750 g</strong>");
      expect(html).toContain("<strong>6</strong>");
      expect(html).toContain("<strong>un puñado</strong>");
      expect(html).toMatch(new RegExp(`<a[^>]*href="${path}"[^>]*>${escapeRegExp(back(4))}</a>`));
      expect(html).toContain(escaped(m.recipeQuantitiesUnchanged));
    });

    it("shows no muted line when every quantity is a number", () => {
      expect(page(shown(6))).not.toContain(escaped(m.recipeQuantitiesUnchanged));
    });

    it("at its own number, 0, abc or no number, shows the recipe as written with no way back", () => {
      for (const search of [4, 0, "abc", undefined]) {
        const html = page(shown(search), handful);
        expect(html).toContain("<strong>500 g</strong>");
        expect(html).not.toContain(back(4));
        expect(html).not.toContain(escaped(m.recipeQuantitiesUnchanged));
      }
    });

    it("links − and + to one fewer and one more, and to the bare page at its own number", () => {
      const atFive = page(5);
      expect(control(atFive, m.recipeServingsFewer)).toContain(`href="${path}"`);
      expect(control(atFive, m.recipeServingsMore)).toContain(`href="${path}?servings=6"`);
      expect(control(page(3), m.recipeServingsMore)).toContain(`href="${path}"`);
    });

    it("at 1, − is no link and says it is disabled", () => {
      const fewer = control(page(1), m.recipeServingsFewer);
      expect(fewer).toMatch(/^<span/);
      expect(fewer).not.toContain("href=");
      expect(fewer).toContain('aria-disabled="true"');
    });

    // Every box has the width it has beside another, half the row less the
    // gap, and a lone one is centred with that width (DESIGN.md, "Boxes side
    // by side"): in a row of four columns, a box spans two, and a lone one
    // starts at the second.
    it("keeps a box half the row wide, and centres a lone one", () => {
      const boxes = (html: string) =>
        [...html.matchAll(/<div class="([^"]*rounded-card bg-accent-soft[^"]*)"/g)].map(
          ([, classes = ""]) => classes.split(" "),
        );
      const row = (html: string) => /<dl class="([^"]*)"/.exec(html)?.[1]?.split(" ") ?? [];

      const both = page(4);
      expect(row(both)).toContain("grid-cols-4");
      expect(boxes(both)).toHaveLength(2);
      for (const box of boxes(both)) {
        expect(box).toContain("col-span-2");
        expect(box).not.toContain("col-start-2");
      }
      for (const lone of [
        page(4, { ...recipe, time: null }),
        page(null, { ...recipe, servings: null }),
      ]) {
        expect(row(lone)).toContain("grid-cols-4");
        expect(boxes(lone)).toHaveLength(1);
        expect(boxes(lone)[0]).toEqual(expect.arrayContaining(["col-span-2", "col-start-2"]));
      }
    });

    // The time's value is as tall as the servings' stepper and centred in it,
    // so the two numbers stand on one line.
    it("gives the time's value the stepper's height, centred", () => {
      const time = /<dd class="([^"]*)">[^<]*40 min<\/dd>/.exec(page(4))?.[1]?.split(" ") ?? [];
      expect(time).toEqual(expect.arrayContaining(["min-h-12", "items-center"]));
    });

    // The issue's "At an end" is both ends: + at the top does nothing.
    it("at the top, + is no link and says it is disabled", () => {
      for (const [shownAt, of] of [
        [99, recipe],
        [120, { ...recipe, servings: 120 }],
      ] as const) {
        const more = control(page(shownAt, of), m.recipeServingsMore);
        expect(more).toMatch(/^<span/);
        expect(more).not.toContain("href=");
        expect(more).toContain('aria-disabled="true"');
      }
    });

    it("says the way back to a recipe for 1 in the singular", () => {
      expect(page(2, { ...recipe, servings: 1 })).toContain(back(1));
    });

    it("shows no control, no way back and no muted line for a recipe with no servings", () => {
      const none = { ...handful, servings: null };
      const html = page(shown(6, null), none);
      expect(html).not.toContain(escaped(m.recipeServings));
      expect(html).toContain("<strong>500 g</strong>");
      expect(html).not.toContain(escaped(m.recipeQuantitiesUnchanged));
      expect(control(html, m.recipeServingsMore)).toBe("");
    });

    it("names the page with no search in its <head>", () => {
      const head = pageHead(lang, "https://example.com", {
        path: `/recipes/${ID}`,
        title: recipe.title,
        description: m.recipeDescription,
      });
      for (const link of head.links) expect(link.href).not.toContain("?");
    });

    // The page's one main button opens the cooking mode for the servings
    // shown; a recipe with no steps has nothing to cook step by step.
    it("offers to cook step by step, for the servings shown, when it has steps", () => {
      const cook = (html: string) =>
        new RegExp(`<a href="([^"]*)"[^>]*>${escaped(m.recipeCook)}</a>`)
          .exec(html)?.[1]
          ?.replaceAll("&amp;", "&");
      expect(cook(page(4))).toBe(`/${lang}/recipes/${ID}/cook`);
      expect(cook(page(6))).toBe(`/${lang}/recipes/${ID}/cook?servings=6`);
      expect(page(4, { ...recipe, steps: [] })).not.toContain(escaped(m.recipeCook));
    });
  });

  describe("a recipe", () => {
    const html = renderToString(
      <RecipeView lang={lang} messages={m} recipe={recipe} deleteAction={DELETE} />,
    );
    // What the page shows outside the sheet's dialog.
    const page = html.replace(/<dialog[^>]*>.*<\/dialog>/, "");
    const sheet = /<dialog[^>]*>(.*)<\/dialog>/.exec(html)?.[1] ?? "";

    it("shows its icon large, its title, servings and time in minutes, ingredients and numbered steps", () => {
      expect(page).toMatch(/<img[^>]*src="[^"]*plate[^"]*"[^>]*alt=""/);
      expect(page).toMatch(/<h1[^>]*lang="es"[^>]*>Tortilla de patatas<\/h1>/);
      // The number between "−" and "+" (issue #162).
      expect(page).toMatch(/<dd[^>]*>.*<span aria-live="polite"[^>]*>4<\/span>.*<\/dd>/);
      expect(page).toMatch(/<dd[^>]*>40 min<\/dd>/);
      // Quantity and unit bold, the name beside.
      expect(page).toMatch(/<strong>500 g<\/strong> patatas/);
      expect(page).toMatch(/<strong>4<\/strong> huevos/);
      expect(html).toMatch(
        /<ol[^>]*lang="es"[^>]*><li[^>]*><span aria-hidden="true"[^>]*>1<\/span><span>Pela y corta las patatas\.<\/span><\/li><li[^>]*><span aria-hidden="true"[^>]*>2<\/span><span>Cuaja la tortilla\.<\/span><\/li><\/ol>/,
      );
    });

    it("links its source, and its edit form", () => {
      expect(html).toMatch(/href="https:\/\/example\.com\/tortilla"/);
      expect(html).toMatch(
        new RegExp(`href="/${lang}/recipes/${ID}/edit"[^>]*>${escaped(m.recipeEdit)}<`),
      );
    });

    // A link only asks: preloading or a crawler following it deletes nothing.
    // With JavaScript a click opens the sheet, whose form is the delete page's.
    it("links its delete confirmation in the danger colour, and holds no form outside the sheet", () => {
      expect(page).toMatch(
        new RegExp(
          `<a href="/${lang}/recipes/${ID}/delete"[^>]*text-danger[^>]*>${escaped(m.recipeDelete)}</a>`,
        ),
      );
      expect(page).not.toContain("<form");
    });

    it("in its sheet, says it is deleting once its form is sent", () => {
      const working = whileWorking(
        { label: m.workingDeleting, on: DELETE },
        <RecipeView lang={lang} messages={m} recipe={recipe} deleteAction={DELETE} />,
      );
      const inside = /<dialog[^>]*>(.*)<\/dialog>/.exec(working)?.[1] ?? "";

      expect(busyButton(inside, m.workingDeleting)).toMatch(/aria-busy="true"/);
      expect(inside).toMatch(/<section[^>]*inert=""/);
    });

    it("asks in its sheet with the delete page's form, the focus on cancel", () => {
      expect(sheet).toContain(escaped(m.recipeDeleteHeading));
      expect(sheet).toMatch(/<img[^>]*alt=""/);
      expect(sheet).toMatch(
        new RegExp(
          `<form(?=[^>]*\\saction="${DELETE}")(?=[^>]*\\smethod="post")[^>]*><input type="hidden" name="lang" value="${lang}"/><input type="hidden" name="id" value="${ID}"/>`,
        ),
      );
      expect(sheet).toMatch(/<form method="dialog"[^>]*><button[^>]*autofocus=""/i);
      expect(sheet.match(/autofocus/gi)).toHaveLength(1);
    });

    // The recipe keeps the language it was written in, whatever the interface's.
    it("marks its own content with the recipe's language", () => {
      const html = renderToString(
        <RecipeView
          lang={lang}
          messages={m}
          recipe={{ ...recipe, language: "it" }}
          deleteAction={DELETE}
        />,
      );
      expect(html).toMatch(/<h1[^>]*lang="it"/);
      expect(html).toMatch(/<ul[^>]*lang="it"/);
      expect(html).toMatch(/<ol[^>]*lang="it"/);
    });

    it("leaves out servings, time and source when it has none", () => {
      const bare = renderToString(
        <RecipeView
          lang={lang}
          messages={m}
          recipe={{ ...recipe, servings: null, time: null, source: null }}
          deleteAction={DELETE}
        />,
      );
      expect(bare).not.toContain(escaped(m.recipeServings));
      expect(bare).not.toContain(escaped(m.recipeTime));
      expect(bare).not.toContain("https://example.com");
    });
  });

  describe("the form", () => {
    const render = (props: Partial<Parameters<typeof RecipeFormView>[0]> = {}) =>
      renderToString(
        <RecipeFormView
          lang={lang}
          messages={m}
          action="/_serverFn/save"
          recipe={undefined}
          draft={undefined}
          error={undefined}
          {...props}
        />,
      );
    const names = (html: string) => inputs(html).map((tag) => attribute(tag, "name"));

    it("for a new recipe, starts empty with 8 ingredient rows and 5 step rows", () => {
      const html = render();
      const fields = names(html);

      expect(fields.filter((n) => n?.startsWith("ingredient-name-"))).toHaveLength(8);
      expect(fields.filter((n) => n?.startsWith("step-text-"))).toHaveLength(5);
      expect(fields).not.toContain("id");
      expect(fields).not.toContain("language");
      expect(html).toMatch(/<form[^>]*action="\/_serverFn\/save"[^>]*method="post"/);
      expect(html).not.toContain("autofocus");
    });

    it("to edit, starts with the recipe, its rows and 3 and 2 more", () => {
      const html = render({ recipe });
      const tags = inputs(html);
      const value = (name: string) =>
        attribute(tags.find((tag) => attribute(tag, "name") === name) ?? "", "value");

      expect(value("title")).toBe("Tortilla de patatas");
      expect(value("ingredient-name-1")).toBe("huevos");
      expect(value("ingredient-order-1")).toBe("2");
      expect(names(html).filter((n) => n?.startsWith("ingredient-name-"))).toHaveLength(5);
      expect(names(html).filter((n) => n?.startsWith("step-text-"))).toHaveLength(4);
      expect(html).toContain("Cuaja la tortilla.");
      expect(value("id")).toBe(ID);
      // The recipe's own language goes back with it, not the page's.
      expect(value("language")).toBe("es");
    });

    it("shows a refused field's text on it alone, with the focus, and keeps what was typed", () => {
      const draft = readRecipeForm(
        (() => {
          const data = new FormData();
          data.set("title", "Tortilla");
          data.set("source", "localhost");
          data.set("ingredient-name-0", "patatas");
          data.set("step-text-0", "Pela.");
          return data;
        })(),
      );
      const html = render({ draft, error: { kind: "source-invalid", field: "source" } });
      const focused = inputs(html).filter((tag) => /\sautofocus=""/.test(tag));

      expect(focused).toHaveLength(1);
      const [tag = ""] = focused;
      expect(attribute(tag, "name")).toBe("source");
      expect(attribute(tag, "aria-invalid")).toBe("true");
      expect(attribute(tag, "value")).toBe("localhost");
      const described = attribute(tag, "aria-describedby")?.split(" ") ?? [];
      expect(described.map((id) => textOf(html, id))).toContain(
        escaped(m.recipeErrorSourceInvalid),
      );
      expect(html).not.toContain(escaped(m.recipeDraftLost));
    });

    it("ties a step's error to its text area, which has the focus", () => {
      const html = render({ error: { kind: "steps-missing", field: "step-text-0" } });
      const focused = inputs(html).filter((tag) => /\sautofocus=""/.test(tag));

      expect(focused).toHaveLength(1);
      const [tag = ""] = focused;
      expect(tag).toMatch(/^<textarea/);
      expect(attribute(tag, "name")).toBe("step-text-0");
      const described = attribute(tag, "aria-describedby")?.split(" ") ?? [];
      expect(described.map((id) => textOf(html, id))).toContain(escaped(m.recipeErrorStepsMissing));
      // Centred, on one line or on two, as every field's.
      const [errorId = ""] = described;
      const error = new RegExp(`<p id="${errorId}" class="([^"]*)"`).exec(html)?.[1]?.split(" ");
      expect(error).toContain("text-center");
      expect(error).not.toContain("text-left");
    });

    // The icon, version C: the line of what the recipe will have, and a
    // <details> of radio tiles, which works with no JavaScript.
    const radios = (html: string) =>
      inputs(html).filter((tag) => /type="radio"/.test(tag) && attribute(tag, "name") === "icon");
    const checked = (html: string) =>
      radios(html)
        .filter((tag) => /\schecked=""/.test(tag))
        .map((tag) => attribute(tag, "value"));

    it("offers Automático and every icon, Automático checked on a new recipe", () => {
      const html = render();

      expect(radios(html).map((tag) => attribute(tag, "value"))).toEqual([
        "",
        "tomato",
        "carrot",
        "aubergine",
        "avocado",
        "bean",
        "bread",
        "broccoli",
        "cheese",
        "garlic",
        "lemon",
        "mushroom",
        "olives-pitted",
        "olives-sprig",
        "pea-pod",
        "red-onion",
        "strawberry",
        "plate",
      ]);
      expect(checked(html)).toEqual([""]);
      expect(html).toMatch(/<details[^>]*>.*<summary[^>]*>/);
      expect(html).toContain(escaped(m.recipeFormIconAutoHint));
    });

    it("to edit, checks the icon chosen, or Automático with the guess named", () => {
      const chosen = render({ recipe: { ...recipe, icon: "lemon", iconChosen: true } });
      const guessed = render({ recipe: { ...recipe, icon: "tomato", iconChosen: false } });

      expect(checked(chosen)).toEqual(["lemon"]);
      expect(chosen).toContain(escaped(m.recipeFormIconChosen));
      expect(checked(guessed)).toEqual([""]);
      expect(guessed).toContain(escaped(m.recipeFormIconGuessed.replace("{icon}", m.iconTomato)));
    });

    it("keeps the icon picked in the draft", () => {
      const draft = readRecipeForm(
        (() => {
          const data = new FormData();
          data.set("title", "Tortilla");
          data.set("icon", "cheese");
          return data;
        })(),
      );

      expect(
        checked(render({ draft, error: { kind: "steps-missing", field: "step-text-0" } })),
      ).toEqual(["cheese"]);
    });

    it("has servings and time side by side as numbers, with their unit inside", () => {
      const html = render();
      const tag = (name: string) => inputs(html).find((t) => attribute(t, "name") === name) ?? "";

      for (const [name, unit] of [
        ["servings", m.recipeFormServingsUnit],
        ["time", m.recipeFormTimeUnit],
      ] as const) {
        expect(tag(name)).toMatch(/\sinputmode="numeric"/i);
        const described = attribute(tag(name), "aria-describedby")?.split(" ") ?? [];
        expect(described.map((id) => textOf(html, id))).toContain(escaped(unit));
      }
    });

    // An ingredient takes two lines, each field with its own label inside
    // ("Nº", "Cantidad", "Unidad", "Ingrediente"), named by it and then the
    // row's hidden legend; there are no column headings (DESIGN.md, the form).
    it("gives each ingredient's field its own label, and no column headings", () => {
      const html = render();
      const field = (name: string) => inputs(html).find((t) => attribute(t, "name") === name) ?? "";

      for (const [name, label] of [
        ["ingredient-order-2", m.recipeFormOrder],
        ["ingredient-quantity-2", m.recipeFormQuantity],
        ["ingredient-unit-2", m.recipeFormUnit],
        ["ingredient-name-2", m.recipeFormIngredient],
      ] as const) {
        const id = attribute(field(name), "id") ?? "";
        const text = escapeRegExp(escaped(label));
        expect(html).toMatch(
          new RegExp(`<label[^>]*for="${id}"[^>]*><span[^>]*>${text}</span></label>`),
        );
        const [labelId = "", legendId = "", ...rest] =
          attribute(field(name), "aria-labelledby")?.split(" ") ?? [];
        expect(html).toMatch(new RegExp(`id="${labelId}"[^>]*><span[^>]*>${text}</span>`));
        expect(textOf(html, legendId)).toBe(escaped(`${m.recipeFormIngredient} 3`));
        expect(rest).toEqual([]);
      }
      expect(html).not.toContain('aria-hidden="true" class="grid');
    });

    // The page the server renders is the form with no JavaScript: every row,
    // the spare ones included, each with its "Nº". With scripts, CSS hides
    // from the first paint the "Nº" fields and the spare rows (an empty row,
    // unless it is the first of a list with no filled row), and shows the
    // handles; React then takes the rows over (row-order.ts, startingRows).
    it("renders every row and Nº, hiding with scripts the spare rows and Nº, and the handles without", () => {
      const classesOf = (html: string, name: string) =>
        new RegExp(`<fieldset[^>]*class="([^"]*)">(?:(?!<fieldset).)*?name="${name}"`, "s")
          .exec(html)?.[1]
          ?.split(" ") ?? [];
      const hidden = (html: string, name: string) =>
        classesOf(html, name).includes("scripting:hidden");

      const created = render();
      expect(hidden(created, "ingredient-name-0")).toBe(false);
      for (const i of [1, 2, 3, 4, 5, 6, 7])
        expect(hidden(created, `ingredient-name-${i}`)).toBe(true);
      expect(hidden(created, "step-text-0")).toBe(false);
      for (const i of [1, 2, 3, 4]) expect(hidden(created, `step-text-${i}`)).toBe(true);

      const edited = render({ recipe });
      expect(hidden(edited, "ingredient-name-0")).toBe(false);
      expect(hidden(edited, "ingredient-name-1")).toBe(false);
      for (const i of [2, 3, 4]) expect(hidden(edited, `ingredient-name-${i}`)).toBe(true);

      // Every "Nº" is still there, in a box hidden with scripts.
      for (const name of ["ingredient-order-0", "ingredient-order-7", "step-order-0"]) {
        const box = new RegExp(
          `<div data-row-number="" class="([^"]*)">(?:(?!data-row-number).)*?name="${name}"`,
          "s",
        ).exec(created)?.[1];
        expect(box?.split(" ")).toContain("scripting:hidden");
      }
      // A handle per row, named for its row, hidden without scripts.
      const handle = new RegExp(
        `<button[^>]*aria-label="${escapeRegExp(escaped(m.recipeFormMoveIngredient.replace("{n}", "3")))}"[^>]*>`,
      ).exec(created)?.[0];
      expect(handle).toMatch(/class="[^"]*\bno-scripting:hidden\b/);
      expect(handle).toContain('data-row-handle=""');
      // "+ Añadir" needs the script, so it shows only with it.
      const addBox = new RegExp(
        `<div class="([^"]*)"><button[^>]*>${escapeRegExp(escaped(m.recipeFormAddIngredient))}`,
      ).exec(created)?.[1];
      expect(addBox?.split(" ")).toContain("no-scripting:hidden");
      // Each list's two hints: today's without scripts, the dots' with them.
      expect(created).toMatch(
        new RegExp(
          `<p class="[^"]*\\bscripting:hidden\\b[^"]*">${escapeRegExp(escaped(m.recipeFormIngredientsHint))}`,
        ),
      );
      expect(created).toMatch(
        new RegExp(
          `<p class="[^"]*\\bno-scripting:hidden\\b[^"]*">${escapeRegExp(escaped(m.recipeFormDragHint))}`,
        ),
      );
    });

    // A 2 px line in the border colour parts one ingredient from the next,
    // with 16 px under it, and none above the first (DESIGN.md, the form).
    it("parts one ingredient from the next with a line", () => {
      const html = render();
      const fieldsets = [
        ...html.matchAll(
          /<fieldset[^>]*class="([^"]*)">(?:(?!<\/fieldset>).)*?name="ingredient-order-/gs,
        ),
      ].map(([, classes = ""]) => classes.split(" "));

      expect(fieldsets.length).toBeGreaterThan(1);
      for (const classes of fieldsets) {
        expect(classes).toEqual(
          expect.arrayContaining([
            "border-t-2",
            "border-border",
            "pt-4",
            "first-of-type:border-t-0",
          ]),
        );
      }
    });

    // The save bar floats as a pill over the form's bottom (DESIGN.md,
    // section 5): "Cancelar" as text at its left, "Guardar receta" filling
    // the rest at the bar's height. The layer lets taps through to the page;
    // the pill takes them back, or neither action would answer a tap.
    // The layout gives a screen with the save bar its room at the bottom
    // (saveBar), so the form keeps none of its own.
    it("leaves the room under the bar to the layout", () => {
      const form = /<form [^>]*class="([^"]*)"/.exec(render())?.[1] ?? "";

      expect(form).not.toMatch(/\bpb-/);
    });

    it("saves from a floating bar: Cancelar at its left, then Guardar receta", () => {
      const html = render();
      const bar =
        /<div class="(?=[^"]*\bpointer-events-none\b)(?=[^"]*\bfixed\b)(?=[^"]*\bbottom-float\b)[^"]*"><div class="(?=[^"]*\bmax-w-3xl\b)(?=[^"]*\bpx-page\b)[^"]*"><div class="([^"]*)">(.*?)<\/div><\/div><\/div>/.exec(
          html,
        );
      const pill = bar?.[1]?.split(" ") ?? [];
      const inside = bar?.[2] ?? "";
      const cancel = inside.indexOf(`>${escaped(m.recipeFormCancel)}</a>`);
      const save = inside.indexOf(`>${escaped(m.recipeFormSave)}</button>`);

      expect(pill).toEqual(
        expect.arrayContaining([
          "pointer-events-auto",
          "h-bar",
          "rounded-control",
          "bg-surface-raised",
          "shadow-float",
        ]),
      );
      expect(cancel).toBeGreaterThan(-1);
      expect(save).toBeGreaterThan(cancel);
      expect(inside).toMatch(new RegExp(`<a href="/${lang}/recipes" class="[^"]*\\bshrink-0\\b`));
      expect(inside).toMatch(
        /<button type="submit" class="(?=[^"]*\bh-touch\b)(?=[^"]*\bflex-1\b)(?![^"]*\bw-full\b)[^"]*bg-main-button/,
      );
    });

    // DESIGN.md's screen rules: an action that waits on the server shows its
    // working state, and nothing else on the step can be pressed.
    it("while saving, says so on its button, and can't be typed in or pressed", () => {
      const html = whileWorking(
        { label: m.workingSaving, on: "/_serverFn/save" },
        <RecipeFormView
          lang={lang}
          messages={m}
          action="/_serverFn/save"
          recipe={undefined}
          draft={undefined}
          error={undefined}
        />,
      );

      expect(busyButton(html, m.workingSaving)).toMatch(/aria-busy="true"/);
      expect(html).toMatch(/<section[^>]*inert=""[^>]*aria-busy="true"/);
      expect(html).toContain(`<p role="status" class="sr-only">${escaped(m.workingSaving)}</p>`);
      const title = inputs(html).find((tag) => attribute(tag, "name") === "title") ?? "";
      expect(title).toMatch(/\sreadOnly=""/i);
    });

    it("says what was typed couldn't be kept when an error comes with no draft", () => {
      const html = render({ error: { kind: "unreachable", field: "title" } });

      expect(html).toContain(escaped(m.recipeErrorUnreachable));
      expect(html).toContain(escaped(m.recipeDraftLost));
    });

    it("takes every value from the tokens", () => {
      const html = render({ recipe, error: { kind: "title-missing", field: "title" } });
      const classes = [...html.matchAll(/class="([^"]*)"/g)].flatMap(([, list = ""]) =>
        list.split(/\s+/),
      );
      expect(classes.filter((name) => /[[(]/.test(name))).toEqual([]);
      expect(html).not.toContain("style=");
    });
  });

  describe("the delete confirmation", () => {
    const render = (error?: "unreachable" | "api-error") =>
      renderToString(
        <RecipeDeleteView
          lang={lang}
          messages={m}
          action="/_serverFn/delete"
          recipe={{ ...recipe, language: "it" }}
          error={error}
        />,
      );
    const html = render();

    it("asks, names the recipe in its own language, and says what is lost", () => {
      expect(html).toMatch(
        new RegExp(`<h1[^>]*>${escapeRegExp(escaped(m.recipeDeleteHeading))}</h1>`),
      );
      expect(html).toMatch(/<[a-z]+[^>]*lang="it"[^>]*>Tortilla de patatas</);
      expect(html).toContain(escaped(m.recipeDeleteWarning));
    });

    // Nothing is deleted until this one form is sent.
    it("has one form, posted to the delete, with the recipe and the language", () => {
      expect(html.match(/<form/g)).toHaveLength(1);
      expect(html).toMatch(/<form[^>]*action="\/_serverFn\/delete"[^>]*method="post"/);
      const value = (name: string) =>
        attribute(inputs(html).find((tag) => attribute(tag, "name") === name) ?? "", "value");
      expect(value("id")).toBe(ID);
      expect(value("lang")).toBe(lang);
      expect(html).toMatch(
        new RegExp(`<button[^>]*type="submit"[^>]*>${escaped(m.recipeDelete)}</button>`),
      );
    });

    // The same content and look as the sheet: the icon, and the red button
    // as wide as the column.
    it("shows the recipe's icon and the red button, wide", () => {
      expect(html).toMatch(/<img[^>]*alt=""/);
      expect(html).toMatch(
        new RegExp(
          `<button type="submit"[^>]*bg-danger-button[^>]*w-full[^>]*>${escaped(m.recipeDelete)}</button>`,
        ),
      );
    });

    it("while deleting, says so on its button, and nothing else can be pressed", () => {
      const html = whileWorking(
        { label: m.workingDeleting, on: "/_serverFn/delete" },
        <RecipeDeleteView
          lang={lang}
          messages={m}
          action="/_serverFn/delete"
          recipe={recipe}
          error={undefined}
        />,
      );

      expect(busyButton(html, m.workingDeleting)).toMatch(/aria-busy="true"/);
      expect(html).toMatch(/<section[^>]*inert=""[^>]*aria-busy="true"/);
      expect(html).toContain(`<p role="status" class="sr-only">${escaped(m.workingDeleting)}</p>`);
    });

    it("cancels with a link back to the recipe", () => {
      expect(html).toMatch(
        new RegExp(`href="/${lang}/recipes/${ID}"[^>]*>${escaped(m.recipeDeleteCancel)}<`),
      );
    });

    it("shows no error unless one came back", () => {
      expect(html).not.toContain('role="alert"');
    });

    it.each([
      ["unreachable", "recipeDeleteUnreachable"],
      ["api-error", "recipeDeleteApiError"],
    ] as const)("on %s, says so", (error, key) => {
      expect(render(error)).toContain(`<p role="alert">${escaped(m[key])}</p>`);
    });
  });
});
