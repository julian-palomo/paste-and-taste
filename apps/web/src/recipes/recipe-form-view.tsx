import type { Language, Messages } from "../i18n/i18n.ts";
import { Button } from "../pieces/button.tsx";
import { TextField } from "../pieces/text-field.tsx";
import { useWorking } from "../pieces/working.tsx";
import { IngredientRows, StepRows } from "./form-rows.tsx";
import { IconChoice } from "./icon-choice.tsx";
import type { RecipeErrorKind, RecipeFormValues } from "./recipe-form.ts";
import type { Recipe } from "./recipes.ts";

// One form for a new recipe and an edited one, which works with no JavaScript:
// posted to a server function, it comes back here with an error and what was
// typed (the draft). Rows are added by filling a spare row, removed by
// clearing one, and reordered by their Orden number.

type FormError = { kind: RecipeErrorKind; field: string };

// Spare rows: a new recipe gets enough for an ordinary one, an edited recipe
// a few more than it has.
const NEW_INGREDIENT_ROWS = 8;
const NEW_STEP_ROWS = 5;
const SPARE_INGREDIENT_ROWS = 3;
const SPARE_STEP_ROWS = 2;

const emptyIngredients = (from: number, count: number) =>
  Array.from({ length: count }, (_, i) => ({
    order: String(from + i + 1),
    quantity: "",
    unit: "",
    name: "",
  }));
const emptySteps = (from: number, count: number) =>
  Array.from({ length: count }, (_, i) => ({ order: String(from + i + 1), text: "" }));

function startingValues(recipe: Recipe | undefined): RecipeFormValues {
  if (!recipe) {
    return {
      title: "",
      servings: "",
      time: "",
      source: "",
      icon: "",
      ingredients: emptyIngredients(0, NEW_INGREDIENT_ROWS),
      steps: emptySteps(0, NEW_STEP_ROWS),
    };
  }
  return {
    title: recipe.title,
    servings: String(recipe.servings ?? ""),
    time: String(recipe.time ?? ""),
    source: recipe.source ?? "",
    // Automático unless the user chose it: a guessed icon is chosen anew.
    icon: recipe.iconChosen ? recipe.icon : "",
    ingredients: [
      ...recipe.ingredients.map((ingredient, i) => ({
        order: String(i + 1),
        quantity: ingredient.quantity ?? "",
        unit: ingredient.unit ?? "",
        name: ingredient.name,
      })),
      ...emptyIngredients(recipe.ingredients.length, SPARE_INGREDIENT_ROWS),
    ],
    steps: [
      ...recipe.steps.map((text, i) => ({ order: String(i + 1), text })),
      ...emptySteps(recipe.steps.length, SPARE_STEP_ROWS),
    ],
  };
}

function errorText(messages: Messages, kind: RecipeErrorKind): string {
  return {
    "title-missing": messages.recipeErrorTitleMissing,
    "source-invalid": messages.recipeErrorSourceInvalid,
    "ingredient-name-missing": messages.recipeErrorIngredientNameMissing,
    "ingredients-missing": messages.recipeErrorIngredientsMissing,
    "steps-missing": messages.recipeErrorStepsMissing,
    refused: messages.recipeErrorRefused,
    unreachable: messages.recipeErrorUnreachable,
    "api-error": messages.recipeErrorApiError,
  }[kind];
}

export function RecipeFormView({
  lang,
  messages,
  action,
  recipe,
  draft,
  error,
}: {
  lang: Language;
  messages: Messages;
  action: string;
  recipe: Recipe | undefined;
  draft: RecipeFormValues | undefined;
  error: FormError | undefined;
}) {
  // Once "Guardar receta" is pressed, the form says so, can't be typed in and
  // can't be pressed until the next page shows (DESIGN.md, the screen rules).
  const { working, dispatch } = useWorking();
  const readOnly = working !== null;
  const values = draft ?? startingValues(recipe);
  // The field the error is on gets its text and the focus; no other does.
  const on = (name: string) =>
    error?.field === name ? errorText(messages, error.kind) : undefined;
  const focus = (name: string) => error?.field === name;
  const cancel = recipe ? `/${lang}/recipes/${recipe.id}` : `/${lang}/recipes`;

  return (
    <>
      <section
        className="flex flex-col gap-8"
        inert={working !== null || undefined}
        aria-busy={working !== null || undefined}
      >
        <div className="text-center">
          <h1>{recipe ? messages.editRecipeHeading : messages.newRecipeHeading}</h1>
        </div>
        {error && !draft && <p className="text-body text-text-muted">{messages.recipeDraftLost}</p>}
        <form
          action={action}
          method="post"
          encType="multipart/form-data"
          className="flex flex-col gap-8"
          onSubmit={() => dispatch({ type: "started", label: messages.workingSaving, on: action })}
        >
          <input type="hidden" name="lang" value={lang} />
          {recipe && <input type="hidden" name="id" value={recipe.id} />}
          {/* An edited recipe keeps its own language, which may not be the page's. */}
          {recipe && <input type="hidden" name="language" value={recipe.language} />}
          <TextField
            label={messages.recipeFormTitle}
            name="title"
            type="text"
            readOnly={readOnly}
            defaultValue={values.title}
            error={on("title")}
            autoFocus={focus("title")}
          />
          <IconChoice messages={messages} initial={values.icon} recipe={recipe} />
          <div className="grid grid-cols-2 gap-4">
            <TextField
              label={messages.recipeFormServings}
              name="servings"
              type="text"
              readOnly={readOnly}
              inputMode="numeric"
              suffix={messages.recipeFormServingsUnit}
              defaultValue={values.servings}
              error={on("servings")}
              autoFocus={focus("servings")}
            />
            <TextField
              label={messages.recipeFormTime}
              name="time"
              type="text"
              readOnly={readOnly}
              inputMode="numeric"
              suffix={messages.recipeFormTimeUnit}
              defaultValue={values.time}
              error={on("time")}
              autoFocus={focus("time")}
            />
          </div>
          <TextField
            label={messages.recipeFormSource}
            name="source"
            type="text"
            readOnly={readOnly}
            hint={messages.recipeFormSourceHint}
            defaultValue={values.source}
            error={on("source")}
            autoFocus={focus("source")}
          />

          {/* Each list's hint: today's, which tells "Nº" sets the order, with
            no JavaScript; the dots', which drag, with it. */}
          <section className="flex flex-col gap-4">
            <h2 className="font-display text-xl font-bold">{messages.recipeFormIngredients}</h2>
            <p className="text-small text-text-muted scripting:hidden">
              {messages.recipeFormIngredientsHint}
            </p>
            <p className="text-small text-text-muted no-scripting:hidden">
              {messages.recipeFormDragHint}
            </p>
            <IngredientRows
              messages={messages}
              readOnly={readOnly}
              on={on}
              focus={focus}
              initial={values.ingredients.map(({ order, ...rest }) => ({ order, values: rest }))}
            />
          </section>

          <section className="flex flex-col gap-4">
            <h2 className="font-display text-xl font-bold">{messages.recipeFormSteps}</h2>
            <p className="text-small text-text-muted scripting:hidden">
              {messages.recipeFormStepsHint}
            </p>
            <p className="text-small text-text-muted no-scripting:hidden">
              {messages.recipeFormDragHint}
            </p>
            <StepRows
              messages={messages}
              readOnly={readOnly}
              on={on}
              focus={focus}
              initial={values.steps.map(({ order, text }) => ({ order, values: { text } }))}
            />
          </section>

          {/* The save bar: "Guardar receta" stays in reach while the form
            scrolls, the form's own submit, floating over the page as the
            bottom navigation does (DESIGN.md, section 5), capped at the
            page's column. "Cancelar" is text at its left, and the button
            fills the rest. The outer layers pass taps through to the page. While a
            row is dragged it steps aside for the × (app.css, data-dragging). */}
          <div className="pointer-events-none fixed inset-x-0 bottom-float transition-transform duration-base ease-standard">
            <div className="mx-auto max-w-3xl px-page">
              <div className="pointer-events-auto flex h-bar items-center gap-1 rounded-control bg-surface-raised p-1 shadow-float">
                <a
                  href={cancel}
                  className="inline-flex min-h-touch shrink-0 items-center px-3 font-bold text-body text-accent underline underline-offset-4 transition-colors hover:text-text"
                >
                  {messages.recipeFormCancel}
                </a>
                <Button
                  kind="main"
                  type="submit"
                  size="bar"
                  busy={working?.on === action ? working.label : undefined}
                >
                  {messages.recipeFormSave}
                </Button>
              </div>
            </div>
          </div>
        </form>
      </section>
      <p role="status" className="sr-only">
        {working?.label ?? ""}
      </p>
    </>
  );
}
