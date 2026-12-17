import { describe, expect, it } from "vitest";
import {
  cookActions,
  cookHref,
  cookIngredientsPage,
  cookScreen,
  cookSearch,
  isLongStep,
} from "../src/recipes/cook-screens.ts";

const ingredients = [{ name: "huevos", quantity: "4", unit: null }];
const steps = ["Uno.", "Dos.", "Tres.", "Cuatro.", "Cinco.", "Seis."];
const recipe = { id: "r1", servings: 4, ingredients, steps };

describe("which screen an address shows", () => {
  it("shows the screen before the steps with no step", () => {
    expect(cookScreen(recipe, undefined)).toEqual({ kind: "before" });
  });

  it("shows each step from 1 to the last", () => {
    for (const n of [1, 2, 3, 4, 5, 6]) {
      expect(cookScreen(recipe, n)).toEqual({ kind: "step", n });
    }
  });

  it("shows the end after the last step", () => {
    expect(cookScreen(recipe, "end")).toEqual({ kind: "end" });
  });

  it("shows the first screen for a step out of range", () => {
    expect(cookScreen(recipe, 0)).toEqual({ kind: "before" });
    expect(cookScreen(recipe, 7)).toEqual({ kind: "before" });
    expect(cookScreen(recipe, -1)).toEqual({ kind: "before" });
  });

  it("starts at step 1 when the recipe has no ingredients", () => {
    const bare = { ...recipe, ingredients: [] };
    expect(cookScreen(bare, undefined)).toEqual({ kind: "step", n: 1 });
    expect(cookScreen(bare, 9)).toEqual({ kind: "step", n: 1 });
  });

  it("shows nothing for a recipe with no steps", () => {
    expect(cookScreen({ ...recipe, steps: [] }, undefined)).toBeNull();
    expect(cookScreen({ ...recipe, steps: [] }, "end")).toBeNull();
  });
});

describe("the address's step as the route reads it", () => {
  it("keeps a whole number, end and the servings", () => {
    expect(cookSearch({ step: 3 })).toEqual({ step: 3 });
    expect(cookSearch({ step: "3" })).toEqual({ step: 3 });
    expect(cookSearch({ step: "end" })).toEqual({ step: "end" });
    expect(cookSearch({ step: 2, servings: 6 })).toEqual({ step: 2, servings: 6 });
  });

  it("drops a step that isn't a whole number", () => {
    expect(cookSearch({ step: 2.5 })).toEqual({});
    expect(cookSearch({ step: "2.5" })).toEqual({});
    expect(cookSearch({ step: "abc" })).toEqual({});
    expect(cookSearch({ servings: "abc" })).toEqual({});
  });
});

describe("the addresses each screen's actions lead to", () => {
  const base = "/es/recipes/r1";

  it("writes the servings only when they aren't the recipe's own", () => {
    expect(cookHref("es", "r1", 2, 6, 4)).toBe(`${base}/cook?step=2&servings=6`);
    expect(cookHref("es", "r1", 2, 4, 4)).toBe(`${base}/cook?step=2`);
    expect(cookHref("es", "r1", "before", 6, 4)).toBe(`${base}/cook?servings=6`);
    expect(cookHref("es", "r1", "end", null, null)).toBe(`${base}/cook?step=end`);
    expect(cookHref("es", "r1", { ingredients: 3 }, 6, 4)).toBe(
      `${base}/cook/ingredients?step=3&servings=6`,
    );
  });

  it("before the steps: leave, and start at step 1", () => {
    const actions = cookActions("es", recipe, { kind: "before" }, 6);
    expect(actions.leave?.href).toBe(`${base}?servings=6`);
    expect(actions.next).toEqual({ href: `${base}/cook?step=1&servings=6`, at: 1 });
    expect(actions.previous).toBeUndefined();
  });

  it("on a middle step: back one, the ingredients and on one, each with the servings", () => {
    const actions = cookActions("es", recipe, { kind: "step", n: 3 }, 6);
    expect(actions.leave?.href).toBe(`${base}?servings=6`);
    expect(actions.previous).toEqual({ href: `${base}/cook?step=2&servings=6`, at: 2 });
    expect(actions.ingredients?.href).toBe(`${base}/cook/ingredients?step=3&servings=6`);
    expect(actions.next).toEqual({ href: `${base}/cook?step=4&servings=6`, at: 4 });
    expect(actions.finish).toBe(false);
  });

  it("on step 1, back to the screen before the steps", () => {
    const actions = cookActions("es", recipe, { kind: "step", n: 1 }, 4);
    expect(actions.previous).toEqual({ href: `${base}/cook`, at: "before" });
  });

  it("on step 1 of a recipe with no ingredients, neither back nor the ingredients", () => {
    const bare = { ...recipe, ingredients: [] };
    const actions = cookActions("es", bare, { kind: "step", n: 1 }, 4);
    expect(actions.previous).toBeUndefined();
    expect(actions.ingredients).toBeUndefined();
    expect(cookActions("es", bare, { kind: "step", n: 2 }, 4).ingredients).toBeUndefined();
  });

  it("on the last step, finish to the end", () => {
    const actions = cookActions("es", recipe, { kind: "step", n: 6 }, 6);
    expect(actions.next).toEqual({ href: `${base}/cook?step=end&servings=6`, at: "end" });
    expect(actions.finish).toBe(true);
  });

  it("at the end: back to the last step, and back to the recipe, with no leave", () => {
    const actions = cookActions("es", recipe, { kind: "end" }, 6);
    expect(actions.leave).toBeUndefined();
    expect(actions.previous).toEqual({ href: `${base}/cook?step=6&servings=6`, at: 6 });
    expect(actions.back?.href).toBe(`${base}?servings=6`);
  });

  it("leaves to the recipe with no search at its own number", () => {
    expect(cookActions("es", recipe, { kind: "step", n: 2 }, 4).leave?.href).toBe(base);
    expect(cookActions("es", recipe, { kind: "end" }, 4).back?.href).toBe(base);
  });
});

describe("a long step", () => {
  it("is one of more than 160 characters, counted as code points", () => {
    expect(isLongStep("a".repeat(160))).toBe(false);
    expect(isLongStep("a".repeat(161))).toBe(true);
    // Each "🍳" is two UTF-16 units and one code point.
    expect(isLongStep("🍳".repeat(160))).toBe(false);
  });
});

// The ingredients' own page, with no JavaScript: only where a step shows
// "Ingredientes". The API refuses a recipe with no ingredients or no steps
// today, so no browser test can make one.
describe("the ingredients' own page", () => {
  it("is there for a recipe with steps and ingredients", () => {
    expect(cookIngredientsPage(recipe)).toBe(true);
  });

  it("is not found for a recipe with no ingredients, or no steps", () => {
    expect(cookIngredientsPage({ ...recipe, ingredients: [] })).toBe(false);
    expect(cookIngredientsPage({ ...recipe, steps: [] })).toBe(false);
  });
});
