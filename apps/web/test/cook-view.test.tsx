import { renderToString } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { messagesFor } from "../src/i18n/i18n.ts";
import type { CookScreen } from "../src/recipes/cook-screens.ts";
import { CookIngredientsPage, CookView } from "../src/recipes/cook-view.tsx";
import type { Recipe } from "../src/recipes/recipes.ts";

const m = messagesFor("es");
const recipe: Recipe = {
  id: "r1",
  title: "Tortilla de patatas",
  language: "es",
  servings: 4,
  time: 40,
  icon: "plate",
  source: null,
  ingredients: [
    { quantity: "500", unit: "g", name: "patatas" },
    { quantity: "4", unit: null, name: "huevos" },
  ],
  steps: ["Pelar.", "Cortar.", "Freír.", "Batir.", "Cuajar.", "Servir."],
} as Recipe;

const render = (screen: CookScreen, servings: number | null = 6, of: Recipe = recipe) =>
  renderToString(
    <CookView lang="es" messages={m} recipe={of} servings={servings} screen={screen} />,
  );
// An attribute as the browser reads it: renderToString writes & as &amp;.
const hrefOf = (html: string, text: string) =>
  new RegExp(`<a href="([^"]*)"[^>]*>(?:<[^>]+>)*${text}<`)
    .exec(html)?.[1]
    ?.replaceAll("&amp;", "&");

describe("before the steps", () => {
  const html = render({ kind: "before" });

  it("lists the ingredients for the servings chosen, each a checkbox", () => {
    expect(html).toContain("<h1>Antes de empezar</h1>");
    expect(html).toContain('<span lang="es">Tortilla de patatas</span>, para 6 raciones');
    expect(html).toContain("<strong>750 g</strong>");
    expect(html).toContain("<strong>6</strong>");
    expect([...html.matchAll(/type="checkbox"/g)]).toHaveLength(2);
    expect(html).not.toContain("<form");
  });

  it("starts at step 1 and leaves to the recipe, with the servings", () => {
    expect(hrefOf(html, m.cookBegin)).toBe("/es/recipes/r1/cook?step=1&servings=6");
    expect(hrefOf(html, m.cookLeave)).toBe("/es/recipes/r1?servings=6");
  });

  it("says when a quantity with no number didn't change", () => {
    const handful = {
      ...recipe,
      ingredients: [{ quantity: "un puñado", unit: null, name: "perejil" }],
    } as Recipe;
    expect(render({ kind: "before" }, 6, handful)).toContain(m.recipeQuantitiesUnchanged);
    expect(html).not.toContain(m.recipeQuantitiesUnchanged);
  });

  it("writes one serving in the singular, and the title alone with none", () => {
    expect(render({ kind: "before" }, 1)).toContain("Tortilla de patatas</span>, para 1 ración");
    const none = render({ kind: "before" }, null, { ...recipe, servings: null } as Recipe);
    expect(none).toMatch(/>Tortilla de patatas<\/span><\/p>/);
  });
});

describe("a step", () => {
  const html = render({ kind: "step", n: 3 });

  it("says where the person is, and shows the step in the recipe's language", () => {
    expect(html).toContain("Paso 3 de 6");
    expect(html).toMatch(/<h1 lang="es"[^>]*>Freír.<\/h1>/);
  });

  // A screen reader hears the new step: its number and its text are one
  // polite live region, which stays in place from one step to the next.
  it("reads the step out when it changes", () => {
    const live = /<div aria-live="polite"[^>]*>(.*?)<\/div>/.exec(html)?.[1] ?? "";
    expect(live).toContain("Paso 3 de 6");
    expect(live).toContain("Freír.");
  });

  it("has its two text actions and Siguiente, each keeping the servings", () => {
    expect(hrefOf(html, m.cookPrevious)).toBe("/es/recipes/r1/cook?step=2&servings=6");
    expect(hrefOf(html, m.cookIngredients)).toBe(
      "/es/recipes/r1/cook/ingredients?step=3&servings=6",
    );
    expect(hrefOf(html, m.cookNext)).toBe("/es/recipes/r1/cook?step=4&servings=6");
    expect(hrefOf(html, m.cookLeave)).toBe("/es/recipes/r1?servings=6");
    expect(html).not.toContain(m.cookFinish);
  });

  it("fills the segments up to this step", () => {
    const segments = [...html.matchAll(/<span class="[^"]*\b(bg-accent(?:-middle)?)(?=[ "])/g)].map(
      ([, tone]) => tone,
    );
    expect(segments).toEqual([
      "bg-accent",
      "bg-accent",
      "bg-accent",
      "bg-accent-middle",
      "bg-accent-middle",
      "bg-accent-middle",
    ]);
  });

  it("finishes on the last step", () => {
    const last = render({ kind: "step", n: 6 });
    expect(hrefOf(last, m.cookFinish)).toBe("/es/recipes/r1/cook?step=end&servings=6");
    expect(last).not.toContain(`>${m.cookNext}<`);
  });

  // The <h1> carries no class: its parent sets its size on its one child.
  it("sets a step of more than 160 characters a size smaller", () => {
    const sizeOf = (text: string) => {
      const long = { ...recipe, steps: [text] } as Recipe;
      const page = render({ kind: "step", n: 1 }, 4, long);
      return /<div class="([^"]*)"><h1 lang="es">/.exec(page)?.[1]?.split(" ") ?? [];
    };
    expect(sizeOf("a".repeat(160))).toContain("*:text-step");
    expect(sizeOf("a".repeat(161))).toContain("*:text-step-long");
    expect(sizeOf("a".repeat(161))).not.toContain("*:text-step");
  });
});

describe("after the last step", () => {
  const html = render({ kind: "end" });

  it("tastes, with the way back to the last step and to the recipe", () => {
    expect(html).toContain("<h1>¡A probar!</h1>");
    expect(html).toContain(m.cookDoneLine);
    expect(html).toContain("wooden-spoon");
    expect(hrefOf(html, m.cookPrevious)).toBe("/es/recipes/r1/cook?step=6&servings=6");
    expect(hrefOf(html, m.cookBack)).toBe("/es/recipes/r1?servings=6");
    expect(html).not.toContain(`>${m.cookLeave}<`);
  });

  it("fills every segment", () => {
    expect(html).not.toMatch(/<span class="[^"]*\bbg-accent-middle\b/);
  });
});

describe("the ingredients' own page, with no JavaScript", () => {
  const html = renderToString(
    <CookIngredientsPage lang="es" messages={m} recipe={recipe} servings={6} step={3} />,
  );

  it("lists them for the servings chosen, and closes back to the same step", () => {
    expect(html).toContain("<h1>Ingredientes</h1>");
    expect(html).toContain("Para 6 raciones");
    expect(html).toContain("<strong>750 g</strong>");
    expect(hrefOf(html, m.cookClose)).toBe("/es/recipes/r1/cook?step=3&servings=6");
  });
});
