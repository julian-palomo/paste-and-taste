import type { Language } from "../i18n/i18n.ts";
import { searchServings } from "./scale.ts";

// The cooking mode's screens and addresses (DESIGN.md, section 10,
// "Cocinar"). Pure, so tests run it on Node. The address is the whole state:
//   /<lang>/recipes/<id>/cook                    the first screen
//   /<lang>/recipes/<id>/cook?step=N             step N
//   /<lang>/recipes/<id>/cook?step=end           after the last step
//   /<lang>/recipes/<id>/cook/ingredients?step=N the ingredients, a page of
//                                                their own with no JavaScript
// each with &servings=N when the number isn't the recipe's own, as on the
// recipe's page.

type Cookable = { ingredients: readonly unknown[]; steps: readonly string[] };

export type CookScreen = { kind: "before" } | { kind: "step"; n: number } | { kind: "end" };
// Where an action goes in place: the screen before the steps, a step, or the end.
export type CookAt = "before" | number | "end";
export type CookSearch = { step?: number | "end"; servings?: number };
// An action's address and, for one that stays in the cooking mode, where it
// goes in place with JavaScript.
export type CookLink = { href: string; at?: CookAt };

// ?step= and ?servings= as the routes read them: a whole number or `end`, and
// a whole number. Whether a step is in range needs the recipe (cookScreen).
export function cookSearch(search: Record<string, unknown>): CookSearch {
  const read: CookSearch = {};
  const step = search.step === "end" ? "end" : searchServings(search.step);
  if (step !== undefined) read.step = step;
  const servings = searchServings(search.servings);
  if (servings !== undefined) read.servings = servings;
  return read;
}

// The screen an address shows. A step that isn't one of the recipe's shows
// the first screen: the one before the steps, or step 1 when there are no
// ingredients to gather. A recipe with no steps has no cooking mode: null.
export function cookScreen(recipe: Cookable, step: number | "end" | undefined): CookScreen | null {
  if (recipe.steps.length === 0) return null;
  if (step === "end") return { kind: "end" };
  if (step !== undefined && Number.isInteger(step) && step >= 1 && step <= recipe.steps.length) {
    return { kind: "step", n: step };
  }
  return recipe.ingredients.length > 0 ? { kind: "before" } : { kind: "step", n: 1 };
}

// Whether the ingredients' own page answers: only where a step has
// "Ingredientes" to open, so not for a recipe with no ingredients, nor one
// with no steps, which has no cooking mode.
export function cookIngredientsPage(recipe: Cookable): boolean {
  return recipe.steps.length > 0 && recipe.ingredients.length > 0;
}

// The search an in-place move writes: the same as cookHref's.
export function cookSearchFor(at: CookAt, servings: number | null, own: number | null) {
  const search: CookSearch = {};
  if (at !== "before") search.step = at;
  if (servings !== null && servings !== own) search.servings = servings;
  return search;
}

export function cookHref(
  lang: Language,
  id: string,
  at: CookAt | { ingredients: number },
  servings: number | null,
  own: number | null,
): string {
  const ingredients = typeof at === "object";
  const search = cookSearchFor(ingredients ? at.ingredients : at, servings, own);
  const query = new URLSearchParams();
  if (search.step !== undefined) query.set("step", String(search.step));
  if (search.servings !== undefined) query.set("servings", String(search.servings));
  const path = `/${lang}/recipes/${id}/cook${ingredients ? "/ingredients" : ""}`;
  return query.size > 0 ? `${path}?${query}` : path;
}

// Each action a screen shows, by its address; an action the screen doesn't
// have is absent. `leave` is "Salir", on every screen but the end, whose
// `back` leaves instead; both go to the recipe's page with the servings.
// `finish` says the next step is the end ("Terminar").
export type CookActions = {
  leave?: CookLink;
  previous?: CookLink;
  ingredients?: CookLink;
  next?: CookLink;
  finish?: boolean;
  back?: CookLink;
};

export function cookActions(
  lang: Language,
  recipe: Cookable & { id: string; servings: number | null },
  screen: CookScreen,
  servings: number | null,
): CookActions {
  const own = recipe.servings;
  const at = (to: CookAt): CookLink => ({
    href: cookHref(lang, recipe.id, to, servings, own),
    at: to,
  });
  const recipePage = `/${lang}/recipes/${recipe.id}`;
  const toRecipe: CookLink = {
    href: servings !== null && servings !== own ? `${recipePage}?servings=${servings}` : recipePage,
  };
  const hasIngredients = recipe.ingredients.length > 0;
  const last = recipe.steps.length;
  if (screen.kind === "before") return { leave: toRecipe, next: at(1) };
  if (screen.kind === "end") return { previous: at(last), back: toRecipe };
  const { n } = screen;
  const actions: CookActions = {
    leave: toRecipe,
    next: at(n < last ? n + 1 : "end"),
    finish: n === last,
  };
  if (n > 1) actions.previous = at(n - 1);
  else if (hasIngredients) actions.previous = at("before");
  if (hasIngredients) {
    actions.ingredients = { href: cookHref(lang, recipe.id, { ingredients: n }, servings, own) };
  }
  return actions;
}

// Over 160 characters a step is set a size smaller (DESIGN.md, section 10,
// "Large type at arm's length"), counted as code points, not UTF-16 units.
export function isLongStep(text: string): boolean {
  return [...text].length > 160;
}
