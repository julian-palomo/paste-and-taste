import tomato from "../drawings/food/tomato.svg?no-inline";
import apron from "../drawings/utensils/apron.svg?no-inline";
import woodenSpoon from "../drawings/utensils/wooden-spoon.svg?no-inline";
import type { Language, Messages } from "../i18n/i18n.ts";
import { Button } from "../pieces/button.tsx";
import { Card } from "../pieces/card.tsx";
import { RecipeIcon } from "./recipe-icon-view.tsx";
import type { RecipeSummary } from "./recipes.ts";

type State =
  | { kind: "ok"; recipes: RecipeSummary[] }
  | { kind: "unreachable" }
  | { kind: "api-error" };

// The user's recipes, the last change first, as the API orders them: one card
// of rows, each the recipe's icon on its tile, its title and a chevron, the
// whole row a link. "Añadir" is in the bottom navigation. <h1> and
// <p role="alert"> carry no class: tests match them exactly.
export function RecipeListView({
  lang,
  messages,
  state,
}: {
  lang: Language;
  messages: Messages;
  state: State;
}) {
  return (
    <section className="flex flex-col gap-6">
      {/* At the left of the top row, beside the avatar, as round 15 drew it. */}
      <div className="flex min-h-touch items-center">
        <h1>{messages.recipesHeading}</h1>
      </div>
      {state.kind !== "ok" ? (
        <div className="text-body text-danger">
          <p role="alert">
            {state.kind === "unreachable" ? messages.recipesUnreachable : messages.recipesApiError}
          </p>
        </div>
      ) : state.recipes.length === 0 ? (
        <Card>
          <div className="flex flex-col items-center gap-6 text-center">
            <div className="flex items-end justify-center gap-4">
              {[apron, woodenSpoon, tomato].map((drawing) => (
                <img key={drawing} src={drawing} alt="" className="size-16" />
              ))}
            </div>
            <p className="text-body">{messages.recipesEmpty}</p>
            <Button kind="main" href={`/${lang}/recipes/new`} wide>
              {messages.recipesAdd}
            </Button>
          </div>
        </Card>
      ) : (
        <ul className="flex flex-col divide-y divide-border rounded-card border-b-2 border-border bg-surface-raised px-3">
          {state.recipes.map((recipe) => (
            <li key={recipe.id}>
              <a
                href={`/${lang}/recipes/${recipe.id}`}
                className="flex min-h-16 items-center gap-4 py-3 text-body font-bold text-text transition-colors hover:text-accent"
              >
                <RecipeIcon icon={recipe.icon} size="row" />
                <span lang={recipe.language} className="flex-1">
                  {recipe.title}
                </span>
                <span aria-hidden="true" className="text-text-muted">
                  ›
                </span>
              </a>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
