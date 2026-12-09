import { readdirSync, readFileSync } from "node:fs";
import { describe, expect, expectTypeOf, it } from "vitest";
import { type MissingIcons, RECIPE_ICONS } from "../src/recipes/recipe-icon.ts";

// The drawings a screen shows are copies, in the app, of DESIGN.md's reference
// drawings in docs/design/: a copy that drifts from its reference fails here.
// apps/web/turbo.json makes docs/design/ an input of these tests, so the cache
// never replays a pass after a drawing changes.

const app = new URL("../src/drawings/", import.meta.url);
const design = new URL("../../../docs/design/", import.meta.url);
const copies = (folder: string) =>
  readdirSync(new URL(`${folder}/`, app)).filter((name) => name.endsWith(".svg"));

describe.each(["food", "utensils"])("the %s drawings", (folder) => {
  it.each(copies(folder))("%s is its reference drawing, byte for byte", (name) => {
    expect(readFileSync(new URL(`${folder}/${name}`, app))).toEqual(
      readFileSync(new URL(`${folder}/${name}`, design)),
    );
  });
});

describe("a recipe's icons", () => {
  // Every name the API can answer has a drawing: the 16 foods, and the plate
  // when no ingredient fits, kept with the utensils.
  it.each(RECIPE_ICONS)("%s has its drawing", (icon) => {
    const folder = icon === "plate" ? "utensils" : "food";
    expect(copies(folder)).toContain(`${icon}.svg`);
  });

  // Fails typecheck when the API answers a name the web app's list lacks.
  it("cover every name the API answers", () => {
    expectTypeOf<MissingIcons>().toEqualTypeOf<never>();
  });

  it("are the 16 foods and the plate", () => {
    expect([...RECIPE_ICONS].sort()).toEqual(
      [...copies("food").map((n) => n.slice(0, -4)), "plate"].sort(),
    );
  });
});

it("the empty list's three drawings are in the app", () => {
  expect(copies("utensils")).toEqual(expect.arrayContaining(["apron.svg", "wooden-spoon.svg"]));
  expect(copies("food")).toContain("tomato.svg");
});
