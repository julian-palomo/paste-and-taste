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

export type Tile = "green" | "peach" | "butter" | "blue" | "lilac";

// Each icon's own tile, fixed, so a recipe keeps its colour wherever it is in
// the list. The tile is the drawing's opposite: reds and browns on green,
// greens on peach, purples on butter, oranges and creams on blue, yellows on
// lilac (the owner, 3 Dec 2026: "no green drawing on the green tile, no lemon
// on butter").
export const TILE_OF: Record<RecipeIconName, Tile> = {
  tomato: "green",
  strawberry: "green",
  bean: "green",
  mushroom: "green",
  avocado: "peach",
  broccoli: "peach",
  "olives-pitted": "peach",
  "olives-sprig": "peach",
  "pea-pod": "peach",
  aubergine: "butter",
  "red-onion": "butter",
  carrot: "blue",
  bread: "blue",
  garlic: "blue",
  plate: "blue",
  lemon: "lilac",
  cheese: "lilac",
};

export function isRecipeIcon(value: unknown): value is RecipeIconName {
  return RECIPE_ICONS.some((icon) => icon === value);
}

// The form's icon line for what is picked: "" is Automático. A recipe whose
// icon wasn't chosen shows the API's guess; one whose icon was chosen has no
// guess to show until it is saved as Automático.
export type IconSummary =
  | { kind: "auto" }
  | { kind: "guessed"; icon: RecipeIconName }
  | { kind: "chosen"; icon: RecipeIconName };

export function iconSummary(
  picked: RecipeIconName | "",
  recipe: { icon: RecipeIconName; iconChosen: boolean } | undefined,
): IconSummary {
  if (picked !== "") return { kind: "chosen", icon: picked };
  if (recipe && !recipe.iconChosen) return { kind: "guessed", icon: recipe.icon };
  return { kind: "auto" };
}
