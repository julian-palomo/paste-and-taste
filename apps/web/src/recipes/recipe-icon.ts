import type { Recipe } from "./recipes.ts";

// The names of a recipe's icon, as the API answers them: a food drawing of
// docs/design/food/, or the plate when no ingredient fits. The type comes from
// the client; the list is the web app's own, since the API's isn't exported.
export type RecipeIconName = Recipe["icon"];

export const RECIPE_ICONS = [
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
] as const satisfies readonly RecipeIconName[];

// Names the API can answer that the list lacks: test/drawings.test.ts makes
// typecheck fail unless this is never.
export type MissingIcons = Exclude<RecipeIconName, (typeof RECIPE_ICONS)[number]>;
