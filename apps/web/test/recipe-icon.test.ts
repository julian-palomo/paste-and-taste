import { describe, expect, it } from "vitest";
import { RECIPE_ICONS, TILE_OF } from "../src/recipes/recipe-icon.ts";

// Each icon has its own tile colour, fixed, chosen so the drawing stands out
// from its tile: the owner, 3 Dec 2026, "no green drawing on the green tile,
// no lemon on butter". A recipe keeps its colour wherever it is in the list.
describe("the tile of each icon", () => {
  it.each(RECIPE_ICONS)("%s has one", (icon) => {
    expect(["green", "peach", "butter", "blue", "lilac"]).toContain(TILE_OF[icon]);
  });

  it.each(["avocado", "broccoli", "olives-pitted", "olives-sprig", "pea-pod"] as const)(
    "%s, a green drawing, is not on the green tile",
    (icon) => {
      expect(TILE_OF[icon]).not.toBe("green");
    },
  );

  it.each(["lemon", "cheese"] as const)("%s, a yellow drawing, is not on butter", (icon) => {
    expect(TILE_OF[icon]).not.toBe("butter");
  });

  it.each(["tomato", "strawberry", "bean"] as const)(
    "%s, a red drawing, is not on peach",
    (icon) => {
      expect(TILE_OF[icon]).not.toBe("peach");
    },
  );

  it.each(["aubergine", "red-onion"] as const)("%s, a purple drawing, is not on lilac", (icon) => {
    expect(TILE_OF[icon]).not.toBe("lilac");
  });
});
