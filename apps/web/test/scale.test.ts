import { describe, expect, it } from "vitest";
import {
  readAmount,
  scaledIngredients,
  scaleQuantity,
  searchServings,
  servingsRange,
  servingsShown,
} from "../src/recipes/scale.ts";

// A recipe for 4, shown for 2, 6 and 3: issue #162's table, in a Spanish recipe.
describe("a quantity scaled from 4 servings", () => {
  const rows: [string, string, string, string][] = [
    ["2", "1", "3", "1,5"],
    ["250", "125", "375", "188"],
    ["1/2", "1/4", "3/4", "0,375"],
    ["1 1/2", "3/4", "2 1/4", "1,13"],
    ["½", "1/4", "3/4", "0,375"],
    ["1,5", "0,75", "2,25", "1,13"],
    ["2-3", "1-1,5", "3-4,5", "1,5-2,25"],
    ["un puñado", "un puñado", "un puñado", "un puñado"],
  ];

  for (const [written, forTwo, forSix, forThree] of rows) {
    it(`writes ${written} for 2, 6 and 3`, () => {
      expect(scaleQuantity(written, 4, 2, "es")).toBe(forTwo);
      expect(scaleQuantity(written, 4, 6, "es")).toBe(forSix);
      expect(scaleQuantity(written, 4, 3, "es")).toBe(forThree);
    });
  }

  it("leaves every quantity exactly as written at the recipe's own number", () => {
    for (const written of ["½", "1 1/2", "1,50", " 2 ", "2–3", "un puñado"]) {
      expect(scaleQuantity(written, 4, 4, "es")).toBe(written);
    }
  });

  it("leaves what isn't a number, and an empty quantity, as written", () => {
    expect(scaleQuantity("al gusto", 4, 6, "es")).toBe("al gusto");
    expect(scaleQuantity("", 4, 6, "es")).toBe("");
    expect(scaleQuantity(null, 4, 6, "es")).toBeNull();
  });

  it("writes a decimal with the recipe's own mark", () => {
    expect(scaleQuantity("2", 4, 3, "es")).toBe("1,5");
    expect(scaleQuantity("2", 4, 3, "en")).toBe("1.5");
    expect(scaleQuantity("1/2", 4, 3, "en")).toBe("0.375");
  });

  it("keeps the dash of a range", () => {
    expect(scaleQuantity("2–3", 4, 2, "es")).toBe("1–1,5");
  });
});

describe("reading a quantity as a number", () => {
  it("reads the forms the issue lists, with spaces around ignored", () => {
    expect(readAmount("2", "es")).toEqual({ value: 2, fraction: false });
    expect(readAmount(" 250 ", "es")).toEqual({ value: 250, fraction: false });
    expect(readAmount("1.5", "es")).toEqual({ value: 1.5, fraction: false });
    expect(readAmount("0,25", "es")).toEqual({ value: 0.25, fraction: false });
    expect(readAmount("3/4", "es")).toEqual({ value: 0.75, fraction: true });
    expect(readAmount("1 1/2", "es")).toEqual({ value: 1.5, fraction: true });
    expect(readAmount("1½", "es")).toEqual({ value: 1.5, fraction: true });
    expect(readAmount("1 ½", "es")).toEqual({ value: 1.5, fraction: true });
    expect(readAmount("⅓", "es")?.value).toBeCloseTo(1 / 3);
    expect(readAmount("⅔", "es")?.fraction).toBe(true);
    expect(readAmount("¼", "es")?.value).toBe(0.25);
    expect(readAmount("¾", "es")?.value).toBe(0.75);
  });

  it("reads nothing from what isn't one number", () => {
    for (const text of ["un puñado", "al gusto", "", "2 huevos", "1/0", "2-3"]) {
      expect(readAmount(text, "es")).toBeNull();
    }
  });

  // The owner, 10 Dec 2026: a point followed by exactly three digits is a
  // thousands mark in a Spanish recipe, and the comma in an English one.
  it("reads the recipe's own thousands mark", () => {
    expect(readAmount("1.000", "es")?.value).toBe(1000);
    expect(readAmount("12.500", "es")?.value).toBe(12500);
    expect(readAmount("1,250", "es")?.value).toBe(1.25);
    expect(readAmount("1,000", "en")?.value).toBe(1000);
    expect(readAmount("1,5", "en")?.value).toBe(1.5);
    expect(readAmount("1.250", "en")?.value).toBe(1.25);
  });

  // A recipe's language is a BCP 47 tag, a region included: its first
  // subtag, in lower case, decides the marks.
  it("reads a tag with a region, or in capitals, by its language", () => {
    expect(scaleQuantity("2", 4, 3, "es-ES")).toBe("1,5");
    expect(scaleQuantity("2", 4, 3, "es-MX")).toBe("1,5");
    expect(scaleQuantity("2", 4, 3, "ES")).toBe("1,5");
    expect(scaleQuantity("1.000", 4, 6, "es-ES")).toBe("1500");
    expect(scaleQuantity("2", 4, 3, "en-GB")).toBe("1.5");
    expect(scaleQuantity("1,000", 4, 6, "en-GB")).toBe("1500");
  });

  // A number that starts with 0 is never a grouped thousand.
  it("reads a number starting with 0 as a decimal, never a thousand", () => {
    expect(readAmount("0.250", "es")?.value).toBe(0.25);
    expect(readAmount("0,250", "en")?.value).toBe(0.25);
    expect(scaleQuantity("0.250", 4, 6, "es")).toBe("0,375");
    expect(scaleQuantity("0,250", 4, 6, "en")).toBe("0.375");
  });

  it("scales a thousand written with its mark, and writes it with none", () => {
    expect(scaleQuantity("1.000", 4, 6, "es")).toBe("1500");
    expect(scaleQuantity("1,000", 4, 6, "en")).toBe("1500");
  });
});

describe("a recipe's ingredients for another number", () => {
  const ingredients = [
    { name: "huevos", quantity: "2", unit: null },
    { name: "perejil", quantity: "un puñado", unit: null },
    { name: "sal", quantity: null, unit: null },
  ];

  it("scales the quantities and leaves the unit and the name", () => {
    const shown = scaledIngredients([{ name: "harina", quantity: "250", unit: "g" }], 4, 6, "es");
    expect(shown.ingredients).toEqual([{ name: "harina", quantity: "375", unit: "g" }]);
  });

  it("says when a quantity with no number was left as written", () => {
    expect(scaledIngredients(ingredients, 4, 6, "es").unchanged).toBe(true);
  });

  it("doesn't count an ingredient with no quantity, nor the recipe's own number", () => {
    const numbersOnly = [ingredients[0], ingredients[2]] as typeof ingredients;
    expect(scaledIngredients(numbersOnly, 4, 6, "es").unchanged).toBe(false);
    expect(scaledIngredients(ingredients, 4, 4, "es").unchanged).toBe(false);
  });

  it("leaves a recipe with no servings as written", () => {
    const shown = scaledIngredients(ingredients, null, null, "es");
    expect(shown.ingredients).toEqual(ingredients);
    expect(shown.unchanged).toBe(false);
  });
});

describe("the number of servings shown", () => {
  it("reads only a whole number from the address", () => {
    expect(searchServings(6)).toBe(6);
    expect(searchServings("6")).toBe(6);
    expect(searchServings("abc")).toBeUndefined();
    expect(searchServings(1.5)).toBeUndefined();
    expect(searchServings("1.5")).toBeUndefined();
    expect(searchServings(undefined)).toBeUndefined();
  });

  it("shows a number from 1 to 99 that isn't the recipe's own, and the own otherwise", () => {
    expect(servingsShown(1, 4)).toBe(1);
    expect(servingsShown(99, 4)).toBe(99);
    expect(servingsShown(6, 4)).toBe(6);
    expect(servingsShown(0, 4)).toBe(4);
    expect(servingsShown(100, 4)).toBe(4);
    expect(servingsShown(undefined, 4)).toBe(4);
    expect(servingsShown(4, 4)).toBe(4);
  });

  it("goes up to the recipe's own number when that is larger than 99", () => {
    expect(servingsRange(4)).toEqual({ min: 1, max: 99 });
    expect(servingsRange(120)).toEqual({ min: 1, max: 120 });
    expect(servingsShown(100, 120)).toBe(100);
    expect(servingsShown(121, 120)).toBe(120);
  });

  it("shows nothing for a recipe with no servings, whatever the address", () => {
    expect(servingsShown(6, null)).toBeNull();
  });
});
