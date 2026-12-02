import { readdirSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { guessIcon, ICONS } from "../src/recipes/recipe-icon.ts";

const DRAWINGS = new URL("../../../docs/design/food", import.meta.url).pathname;

// Ingredients by name only: the guess reads nothing else.
function named(...names: string[]) {
  return names.map((name) => ({ name, quantity: null, unit: null }));
}

describe("the icon guessed from the ingredients", () => {
  it("is the first ingredient that matches a drawing", () => {
    expect(guessIcon(named("lentejas pardinas", "chorizo"), "es")).toBe("bean");
  });

  it("skips what is rarely the main ingredient, such as oil, salt and water", () => {
    expect(guessIcon(named("aceite de oliva", "tomates"), "es")).toBe("tomato");
    expect(guessIcon(named("agua", "sal"), "es")).toBe("plate");
    expect(guessIcon(named("olive oil", "garlic powder", "carrots"), "en")).toBe("carrot");
  });

  it("takes the skipped words out of a name, and reads what is left", () => {
    expect(guessIcon(named("tomates secos en aceite"), "es")).toBe("tomato");
  });

  it("reads the recipe's language, whatever its region", () => {
    expect(guessIcon(named("lemons"), "en")).toBe("lemon");
    expect(guessIcon(named("limones"), "es-ES")).toBe("lemon");
  });

  it("gives plate in a language it has no words for", () => {
    expect(guessIcon(named("tomates"), "fr")).toBe("plate");
  });

  it("gives onion and garlic only when no other ingredient matches", () => {
    expect(guessIcon(named("cebolla", "dientes de ajo", "garbanzos"), "es")).toBe("bean");
    expect(guessIcon(named("cebolla", "sal"), "es")).toBe("red-onion");
    expect(guessIcon(named("garlic", "onion"), "en")).toBe("garlic");
  });

  it("ignores case and accents", () => {
    expect(guessIcon(named("Champiñones"), "es")).toBe("mushroom");
    expect(guessIcon(named("LIMON"), "es")).toBe("lemon");
  });

  it("gives pitted olives before a sprig of olives when the name says so", () => {
    expect(guessIcon(named("aceitunas sin hueso"), "es")).toBe("olives-pitted");
    expect(guessIcon(named("aceitunas negras"), "es")).toBe("olives-sprig");
  });

  // One row per drawing: adding a drawing adds one here.
  it.each([
    ["aubergine", "berenjenas", "aubergine"],
    ["avocado", "aguacate", "avocados"],
    ["bean", "garbanzos", "beans"],
    ["bread", "pan", "bread"],
    ["broccoli", "brócoli", "broccoli"],
    ["carrot", "zanahorias", "carrot"],
    ["cheese", "queso", "cheese"],
    ["garlic", "ajos", "garlic"],
    ["lemon", "limón", "lemons"],
    ["mushroom", "setas", "mushrooms"],
    ["olives-pitted", "aceitunas deshuesadas", "pitted olives"],
    ["olives-sprig", "aceitunas", "olives"],
    ["pea-pod", "guisantes", "peas"],
    ["red-onion", "cebollas", "onion"],
    ["strawberry", "fresas", "strawberries"],
    ["tomato", "tomate", "tomatoes"],
  ])("gives %s for %s and for %s", (icon, spanish, english) => {
    expect(guessIcon(named(spanish), "es")).toBe(icon);
    expect(guessIcon(named(english), "en")).toBe(icon);
  });
});

describe("the icons", () => {
  it("are the food drawings, by their file names, and plate", () => {
    const drawings = readdirSync(DRAWINGS)
      .filter((file) => file.endsWith(".svg"))
      .map((file) => file.slice(0, -".svg".length));

    expect([...ICONS].sort()).toEqual([...drawings, "plate"].sort());
  });
});
