import type { Language, Messages } from "../i18n/i18n.ts";
import { Button } from "../pieces/button.tsx";
import { Card } from "../pieces/card.tsx";
import { Sheet } from "../pieces/sheet.tsx";
import { RecipeDeleteQuestion } from "./recipe-delete-view.tsx";
import { RecipeIcon } from "./recipe-icon-view.tsx";
import type { Recipe } from "./recipes.ts";

const link = "text-accent underline underline-offset-4 transition-colors hover:text-text";

// A recipe, calm and easy to read. Its own content carries its language,
// which may not be the interface's: a recipe stays in the language it was
// written in. Deleting asks first: a link to the question's page, which a
// click opens in a sheet over this page once JavaScript runs.
export function RecipeView({
  lang,
  messages,
  recipe,
  deleteAction,
}: {
  lang: Language;
  messages: Messages;
  recipe: Recipe;
  deleteAction: string;
}) {
  const content = recipe.language;
  return (
    <article className="flex flex-col gap-8">
      <div className="flex min-h-touch items-center">
        <a href={`/${lang}/recipes`} className={`text-body ${link}`}>
          {messages.recipesHeading}
        </a>
      </div>
      <div className="flex flex-col items-center gap-4 text-center">
        <RecipeIcon icon={recipe.icon} size="large" />
        <h1 lang={content}>{recipe.title}</h1>
      </div>
      {(recipe.servings || recipe.time) && (
        <dl className="grid grid-cols-2 gap-4 text-center">
          {recipe.servings && (
            <div className="flex flex-col gap-1 rounded-card bg-accent-soft p-4">
              <dt className="text-small text-text-muted">{messages.recipeServings}</dt>
              <dd className="font-display text-xl font-bold">{recipe.servings}</dd>
            </div>
          )}
          {recipe.time && (
            <div className="flex flex-col gap-1 rounded-card bg-accent-soft p-4">
              <dt className="text-small text-text-muted">{messages.recipeTime}</dt>
              <dd className="font-display text-xl font-bold">
                {messages.recipeMinutes.replace("{minutes}", String(recipe.time))}
              </dd>
            </div>
          )}
        </dl>
      )}
      <section className="flex flex-col gap-3">
        <h2 className="font-display text-xl font-bold">{messages.recipeIngredients}</h2>
        <Card>
          <ul lang={content} className="flex flex-col gap-3 text-body">
            {recipe.ingredients.map((ingredient, i) => {
              const amount = [ingredient.quantity, ingredient.unit].filter(Boolean).join(" ");
              return (
                <li key={`${i}-${ingredient.name}`}>
                  {amount && <strong>{amount}</strong>}
                  {amount ? ` ${ingredient.name}` : ingredient.name}
                </li>
              );
            })}
          </ul>
        </Card>
      </section>
      <section className="flex flex-col gap-3">
        <h2 className="font-display text-xl font-bold">{messages.recipeSteps}</h2>
        {/* An <ol>, so a screen reader still counts the steps; the number in
            its circle is only drawn. */}
        <ol lang={content} className="flex flex-col gap-4 text-body">
          {recipe.steps.map((step, i) => (
            <li key={`${i}-${step.slice(0, 12)}`} className="flex gap-3">
              <span
                aria-hidden="true"
                className="inline-flex size-8 shrink-0 items-center justify-center rounded-control bg-accent-soft font-bold text-on-accent-soft"
              >
                {i + 1}
              </span>
              <span>{step}</span>
            </li>
          ))}
        </ol>
      </section>
      {recipe.source && (
        <p className="flex flex-col gap-1 text-body">
          <span className="text-small text-text-muted">{messages.recipeSource}</span>
          <a href={recipe.source} className={`break-all ${link}`}>
            {recipe.source}
          </a>
        </p>
      )}
      <div className="flex flex-wrap items-center justify-center gap-4">
        <Button kind="text" href={`/${lang}/recipes/${recipe.id}/edit`}>
          {messages.recipeEdit}
        </Button>
        <Sheet
          trigger={{
            href: `/${lang}/recipes/${recipe.id}/delete`,
            text: messages.recipeDelete,
            kind: "danger-text",
          }}
          label={messages.recipeDeleteHeading}
        >
          <RecipeDeleteQuestion
            lang={lang}
            messages={messages}
            action={deleteAction}
            recipe={recipe}
            error={undefined}
            cancel="dialog"
          />
        </Sheet>
      </div>
    </article>
  );
}

// A recipe page, or its edit form, when the API couldn't give the recipe.
export function RecipeUnavailable({
  messages,
  kind,
}: {
  messages: Messages;
  kind: "unreachable" | "api-error";
}) {
  return (
    <section className="flex flex-col gap-6">
      <h1>{messages.recipesHeading}</h1>
      <div className="text-body text-danger">
        <p role="alert">
          {kind === "unreachable" ? messages.recipesUnreachable : messages.recipesApiError}
        </p>
      </div>
    </section>
  );
}
