import type { Language, Messages } from "../i18n/i18n.ts";
import { Button } from "../pieces/button.tsx";
import { useWorking } from "../pieces/working.tsx";
import { RecipeIcon } from "./recipe-icon-view.tsx";
import type { Recipe } from "./recipes.ts";

type DeleteError = "unreachable" | "api-error" | undefined;

// The question before a recipe is deleted: on its own page with no
// JavaScript, and in the sheet over the recipe page with it; both send the
// same form, posted to the delete's server function. On the page, cancelling
// is a link back; in the sheet, a button in a method="dialog" form, which
// closes it, submits nothing and takes the focus, since showModal() would
// otherwise focus the delete.
export function RecipeDeleteQuestion({
  lang,
  messages,
  action,
  recipe,
  error,
  cancel,
}: {
  lang: Language;
  messages: Messages;
  action: string;
  recipe: Recipe;
  error: DeleteError;
  cancel: "link" | "dialog";
}) {
  // Once the delete is sent, the question says so and nothing on it can be
  // pressed until the next page shows (DESIGN.md, the screen rules).
  const { working, dispatch } = useWorking();
  return (
    <>
      <section
        className="mx-auto flex w-full max-w-sm flex-col items-center gap-6 text-center"
        inert={working !== null || undefined}
        aria-busy={working !== null || undefined}
      >
        <RecipeIcon icon={recipe.icon} size="large" />
        <div className="flex flex-col gap-2">
          {cancel === "link" ? (
            <h1>{messages.recipeDeleteHeading}</h1>
          ) : (
            <h2 className="font-display text-xl font-bold">{messages.recipeDeleteHeading}</h2>
          )}
          <p lang={recipe.language} className="font-display text-xl font-bold">
            {recipe.title}
          </p>
        </div>
        <p className="text-body">{messages.recipeDeleteWarning}</p>
        {error && (
          <div className="mx-auto w-fit text-left text-body text-danger">
            <p role="alert">
              {error === "unreachable"
                ? messages.recipeDeleteUnreachable
                : messages.recipeDeleteApiError}
            </p>
          </div>
        )}
        <form
          action={action}
          method="post"
          encType="multipart/form-data"
          className="flex w-full flex-col"
          onSubmit={() =>
            dispatch({ type: "started", label: messages.workingDeleting, on: action })
          }
        >
          <input type="hidden" name="lang" value={lang} />
          <input type="hidden" name="id" value={recipe.id} />
          <Button
            kind="danger"
            type="submit"
            wide
            busy={working?.on === action ? working.label : undefined}
          >
            {messages.recipeDelete}
          </Button>
        </form>
        {cancel === "link" ? (
          <a
            href={`/${lang}/recipes/${recipe.id}`}
            className="inline-flex min-h-touch items-center px-3 font-bold text-body text-accent underline underline-offset-4 transition-colors hover:text-text"
          >
            {messages.recipeDeleteCancel}
          </a>
        ) : (
          <form method="dialog">
            <Button kind="text" type="submit" autoFocus>
              {messages.recipeDeleteCancel}
            </Button>
          </form>
        )}
      </section>
      <p role="status" className="sr-only">
        {working?.label ?? ""}
      </p>
    </>
  );
}

// The question's own page, for a browser with no JavaScript.
export function RecipeDeleteView(props: {
  lang: Language;
  messages: Messages;
  action: string;
  recipe: Recipe;
  error: DeleteError;
}) {
  return <RecipeDeleteQuestion {...props} cancel="link" />;
}
