import type { MouseEvent } from "react";
import type { Language, Messages } from "../i18n/i18n.ts";
import { Button } from "../pieces/button.tsx";
import { Card } from "../pieces/card.tsx";
import { Sheet } from "../pieces/sheet.tsx";
import { cookHref } from "./cook-screens.ts";
import { RecipeDeleteQuestion } from "./recipe-delete-view.tsx";
import { RecipeIcon } from "./recipe-icon-view.tsx";
import type { Recipe } from "./recipes.ts";
import { scaledIngredients, servingsRange } from "./scale.ts";

const link = "text-accent underline underline-offset-4 transition-colors hover:text-text";

// A recipe, calm and easy to read. Its own content carries its language,
// which may not be the interface's: a recipe stays in the language it was
// written in. Deleting asks first: a link to the question's page, which a
// click opens in a sheet over this page once JavaScript runs.
//
// It can be shown for another number of servings (issue #162): `servings` is
// the number the address asks for, already checked (scale.ts, servingsShown),
// and the quantities follow; nothing is saved. "−", "+" and the way back are
// links to the page with that number, the recipe's own being the page with no
// search, so they work with no JavaScript; with it, `onServings` takes a plain
// click and changes the number in place.
export function RecipeView({
  lang,
  messages,
  recipe,
  servings = recipe.servings,
  onServings,
  deleteAction,
}: {
  lang: Language;
  messages: Messages;
  recipe: Recipe;
  servings?: number | null;
  onServings?: (servings: number) => void;
  deleteAction: string;
}) {
  const content = recipe.language;
  const own = recipe.servings;
  const { ingredients, unchanged } = scaledIngredients(recipe.ingredients, own, servings, content);
  const lone = [own && servings, recipe.time].filter(Boolean).length === 1;
  const path = `/${lang}/recipes/${recipe.id}`;
  const hrefFor = (n: number) => (n === own ? path : `${path}?servings=${n}`);
  // A plain click only: one with a modifier, or another button, opens the
  // link as the browser does.
  const go = (n: number) => (event: MouseEvent<HTMLAnchorElement>) => {
    if (!onServings || event.button !== 0) return;
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    onServings(n);
  };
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
        // A box is half the row less the gap, alone or not: two columns of
        // four, and a lone one starts at the second, centred (DESIGN.md,
        // section 10, "Boxes side by side").
        <dl className="grid grid-cols-4 gap-4 text-center">
          {own && servings && (
            <div
              className={`${lone ? "col-start-2 " : ""}col-span-2 flex flex-col gap-1 rounded-card bg-accent-soft p-4`}
            >
              <dt className="text-small text-text-muted">{messages.recipeServings}</dt>
              <dd className="flex items-center justify-center gap-1">
                <Step
                  to={servings > servingsRange(own).min ? servings - 1 : null}
                  label={messages.recipeServingsFewer}
                  glyph="−"
                  hrefFor={hrefFor}
                  go={go}
                />
                {/* At least two digits wide, so the box keeps its size; read
                    out when it changes. */}
                <span
                  aria-live="polite"
                  className="min-w-8 text-center font-display text-xl font-bold tabular-nums"
                >
                  {servings}
                </span>
                <Step
                  to={servings < servingsRange(own).max ? servings + 1 : null}
                  label={messages.recipeServingsMore}
                  glyph="+"
                  hrefFor={hrefFor}
                  go={go}
                />
              </dd>
            </div>
          )}
          {recipe.time && (
            <div
              className={`${lone ? "col-start-2 " : ""}col-span-2 flex flex-col gap-1 rounded-card bg-accent-soft p-4`}
            >
              <dt className="text-small text-text-muted">{messages.recipeTime}</dt>
              <dd className="flex min-h-12 items-center justify-center font-display text-xl font-bold">
                {messages.recipeMinutes.replace("{minutes}", String(recipe.time))}
              </dd>
            </div>
          )}
        </dl>
      )}
      {own && servings !== own && (
        <div className="-mt-4 flex justify-center">
          <Button kind="text" href={path} onClick={go(own)}>
            {own === 1
              ? messages.recipeServingsBackOne
              : messages.recipeServingsBack.replace("{n}", String(own))}
          </Button>
        </div>
      )}
      {recipe.steps.length > 0 && (
        // The page's one main button: the cooking mode, for the servings shown.
        <Button kind="main" wide href={cookHref(lang, recipe.id, "before", servings, own)}>
          {messages.recipeCook}
        </Button>
      )}
      <section className="flex flex-col gap-3">
        <h2 className="font-display text-xl font-bold">{messages.recipeIngredients}</h2>
        <Card>
          <ul lang={content} className="flex flex-col gap-3 text-body">
            {ingredients.map((ingredient, i) => {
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
        {unchanged && (
          <p className="text-small text-text-muted">{messages.recipeQuantitiesUnchanged}</p>
        )}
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

// "−" or "+" beside the number (DESIGN.md, section 10, "Stepping a number"):
// a link to the page with one fewer or one more, 48px, accent and bold with no
// underline, named for a screen reader. At an end it does nothing and says so,
// to a screen reader by aria-disabled and to the eye by its dashed circle,
// not by its colour alone.
function Step({
  to,
  label,
  glyph,
  hrefFor,
  go,
}: {
  to: number | null;
  label: string;
  glyph: string;
  hrefFor: (n: number) => string;
  go: (n: number) => (event: MouseEvent<HTMLAnchorElement>) => void;
}) {
  const shape =
    "inline-flex size-12 shrink-0 items-center justify-center rounded-control font-display text-xl font-bold";
  if (to === null) {
    return (
      // biome-ignore lint/a11y/useFocusableInteractive: an end does nothing, so the keyboard doesn't stop on it; its role and aria-disabled tell a screen reader it is the same control, disabled.
      // biome-ignore lint/a11y/useSemanticElements: an <a> with no href isn't a link at all; this one says it is the stepper's link, disabled.
      <span
        role="link"
        aria-disabled="true"
        className={`${shape} border-2 border-dashed border-border-control text-text-muted`}
      >
        <span aria-hidden="true">{glyph}</span>
        <span className="sr-only">{label}</span>
      </span>
    );
  }
  return (
    <a
      href={hrefFor(to)}
      onClick={go(to)}
      className={`${shape} text-accent transition-colors hover:text-text`}
    >
      <span aria-hidden="true">{glyph}</span>
      <span className="sr-only">{label}</span>
    </a>
  );
}
