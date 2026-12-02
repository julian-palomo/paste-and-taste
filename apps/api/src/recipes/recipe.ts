import type { Icon } from "./recipe-icon.ts";

// A recipe as the recipes module works with it. The copy owner is not here:
// it is who asks, passed beside the recipe, and never part of what is answered.

type Ingredient = { name: string; quantity: string | null; unit: string | null };

// What a client sends to add or replace a recipe.
export type RecipeInput = {
  title: string;
  // A BCP 47 tag: a recipe stays in the language it came in.
  language: string;
  // How many people it is for, and how long it takes in minutes: whole
  // numbers of 1 or more, or null.
  servings: number | null;
  time: number | null;
  ingredients: Ingredient[];
  steps: string[];
  // The link it came from, or null.
  source: string | null;
  // The icon the user chose, or null to have it guessed from the ingredients.
  icon: Icon | null;
};

type Stamped = { id: string; createdAt: Date; updatedAt: Date };

// A recipe as the repository keeps it: `icon` is the chosen one, or null. A
// chosen icon may be a name the list no longer has.
export type StoredRecipe = Omit<RecipeInput, "icon"> & Stamped & { icon: string | null };

export type StoredRecipeSummary = Pick<
  StoredRecipe,
  "id" | "title" | "language" | "icon" | "ingredients"
>;

// A recipe as it is answered: `icon` is the chosen one, else the guess.
export type Recipe = Omit<RecipeInput, "icon"> & Stamped & { icon: Icon; iconChosen: boolean };

export type RecipeSummary = { id: string; title: string; language: string; icon: Icon };
