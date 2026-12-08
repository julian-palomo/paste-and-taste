import { useId } from "react";
import type { Language, Messages } from "../i18n/i18n.ts";
import { Button } from "../pieces/button.tsx";
import { FieldError, TextField } from "../pieces/text-field.tsx";
import { useWorking } from "../pieces/working.tsx";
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

// A step's text: a text area, which no shared piece has yet, named by its
// row's legend; the same hint and error tie as TextField.
function StepText({
  labelledBy,
  name,
  defaultValue,
  error,
  readOnly,
}: {
  labelledBy: string;
  name: string;
  defaultValue: string;
  error: string | undefined;
  readOnly: boolean;
}) {
  const id = useId();
  const errorId = `${id}-error`;
  return (
    <div className="flex w-full flex-col gap-2">
      <textarea
        id={id}
        name={name}
        defaultValue={defaultValue}
        rows={3}
        readOnly={readOnly}
        aria-labelledby={labelledBy}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? errorId : undefined}
        // biome-ignore lint/a11y/noAutofocus: only a field with an error is given the focus, after its form was sent, so a screen reader reads the field with its error.
        autoFocus={error !== undefined}
        className="w-full rounded-card border-2 border-border-control bg-surface-raised px-5 py-3 text-body text-text aria-invalid:border-danger read-only:border-border read-only:text-text-muted"
      />
      {error && <FieldError id={errorId} text={error} />}
    </div>
  );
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
  const id = useId();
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
  // Each row's hidden legend, which names its fields after their own labels.
  const ingredientRow = (i: number) => `${id}-ingredient-${i}`;
  const stepRow = (i: number) => `${id}-step-${i}`;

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
        {/* Padded at the bottom, so the bar that holds "Guardar receta" never
          covers the last field. */}
        <form
          action={action}
          method="post"
          encType="multipart/form-data"
          className="flex flex-col gap-8 pb-36"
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

          <section className="flex flex-col gap-4">
            <h2 className="font-display text-xl font-bold">{messages.recipeFormIngredients}</h2>
            <p className="text-small text-text-muted">{messages.recipeFormIngredientsHint}</p>
            {/* An ingredient is two lines, so what is typed is read whole at
              390 px: its number at the left, then the quantity (100 px) and
              the unit, and under them the ingredient at full width. A 2 px
              line in the border colour parts one ingredient from the next,
              with 16 px above and below it, and no card around it. */}
            {values.ingredients.map((row, i) => (
              <fieldset
                key={`ingredient-${i}`}
                className="flex items-start gap-2 border-t-2 border-border pt-4 first-of-type:border-t-0 first-of-type:pt-0"
              >
                <legend id={ingredientRow(i)} className="sr-only">
                  {`${messages.recipeFormIngredient} ${i + 1}`}
                </legend>
                <div className="w-14 shrink-0">
                  <TextField
                    label={messages.recipeFormOrder}
                    row={{ legend: ingredientRow(i) }}
                    name={`ingredient-order-${i}`}
                    type="text"
                    readOnly={readOnly}
                    inputMode="numeric"
                    defaultValue={row.order}
                  />
                </div>
                <div className="flex min-w-0 flex-1 flex-col gap-4">
                  <div className="flex gap-2">
                    <div className="w-25 shrink-0">
                      <TextField
                        label={messages.recipeFormQuantity}
                        row={{ legend: ingredientRow(i) }}
                        name={`ingredient-quantity-${i}`}
                        type="text"
                        readOnly={readOnly}
                        defaultValue={row.quantity}
                      />
                    </div>
                    <div className="min-w-0 flex-1">
                      <TextField
                        label={messages.recipeFormUnit}
                        row={{ legend: ingredientRow(i) }}
                        name={`ingredient-unit-${i}`}
                        type="text"
                        readOnly={readOnly}
                        defaultValue={row.unit}
                      />
                    </div>
                  </div>
                  <TextField
                    label={messages.recipeFormIngredient}
                    row={{ legend: ingredientRow(i) }}
                    name={`ingredient-name-${i}`}
                    type="text"
                    readOnly={readOnly}
                    defaultValue={row.name}
                    error={on(`ingredient-name-${i}`)}
                    autoFocus={focus(`ingredient-name-${i}`)}
                  />
                </div>
              </fieldset>
            ))}
          </section>

          <section className="flex flex-col gap-4">
            <h2 className="font-display text-xl font-bold">{messages.recipeFormSteps}</h2>
            <p className="text-small text-text-muted">{messages.recipeFormStepsHint}</p>
            {values.steps.map((row, i) => (
              <fieldset key={`step-${i}`} className="grid grid-cols-12 items-start gap-2">
                <legend id={stepRow(i)} className="sr-only">
                  {`${messages.recipeFormStep} ${i + 1}`}
                </legend>
                <div className="col-span-2">
                  <TextField
                    label={messages.recipeFormOrder}
                    row={{ legend: stepRow(i) }}
                    name={`step-order-${i}`}
                    type="text"
                    readOnly={readOnly}
                    inputMode="numeric"
                    defaultValue={row.order}
                  />
                </div>
                <div className="col-span-10">
                  <StepText
                    labelledBy={stepRow(i)}
                    name={`step-text-${i}`}
                    defaultValue={row.text}
                    error={on(`step-text-${i}`)}
                    readOnly={readOnly}
                  />
                </div>
              </fieldset>
            ))}
          </section>

          {/* The save bar: "Guardar receta" stays in reach while the form
            scrolls, the form's own submit, floating over the page as the
            bottom navigation does (DESIGN.md, section 5), capped at the
            page's column. "Cancelar" is text at its left, and the button
            fills the rest. The outer layers pass taps through to the page. */}
          <div className="pointer-events-none fixed inset-x-0 bottom-float">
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
