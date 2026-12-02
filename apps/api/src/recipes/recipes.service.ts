import type { Recipe, RecipeInput, RecipeSummary, StoredRecipe } from "./recipe.ts";
import { guessIcon, type Icon, isIcon } from "./recipe-icon.ts";
import { RecipeNotFoundError } from "./recipe-not-found-error.ts";
import type { RecipesRepository } from "./recipes.repository.ts";

// What the recipes routes need that isn't HTTP: a user's recipes, found or
// refused, and an edit saved with its time. `userId` is the signed-in user,
// who is the copy owner of every recipe they reach.
export type RecipesService = {
  list(userId: string): Promise<RecipeSummary[]>;
  get(userId: string, id: string): Promise<Recipe>;
  add(userId: string, input: RecipeInput): Promise<Recipe>;
  edit(userId: string, id: string, input: RecipeInput): Promise<Recipe>;
  delete(userId: string, id: string): Promise<void>;
};

// The chosen icon while the list still has it, else the guess, which follows
// every edit of the ingredients.
function iconOf(recipe: Pick<StoredRecipe, "icon" | "ingredients" | "language">): {
  icon: Icon;
  iconChosen: boolean;
} {
  return recipe.icon !== null && isIcon(recipe.icon)
    ? { icon: recipe.icon, iconChosen: true }
    : { icon: guessIcon(recipe.ingredients, recipe.language), iconChosen: false };
}

function answered(recipe: StoredRecipe): Recipe {
  return { ...recipe, ...iconOf(recipe) };
}

// The clock stamps when a recipe is created and changed; tests pass their own.
export function createRecipesService(
  repository: RecipesRepository,
  clock: () => Date = () => new Date(),
): RecipesService {
  return {
    async list(userId) {
      return (await repository.list(userId)).map((recipe) => ({
        id: recipe.id,
        title: recipe.title,
        language: recipe.language,
        icon: iconOf(recipe).icon,
      }));
    },

    async get(userId, id) {
      const recipe = await repository.find(userId, id);
      if (!recipe) throw new RecipeNotFoundError();
      return answered(recipe);
    },

    add: async (userId, input) => answered(await repository.add(userId, input, clock())),

    async edit(userId, id, input) {
      const recipe = await repository.replace(userId, id, input, clock());
      if (!recipe) throw new RecipeNotFoundError();
      return answered(recipe);
    },

    async delete(userId, id) {
      if (!(await repository.remove(userId, id))) throw new RecipeNotFoundError();
    },
  };
}
