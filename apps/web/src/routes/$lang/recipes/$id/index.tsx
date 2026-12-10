import { createFileRoute, notFound, redirect } from "@tanstack/react-router";
import { pageHead } from "../../../../head.ts";
import { messagesFor, parseLanguage } from "../../../../i18n/i18n.ts";
import { keepErrorOnServer } from "../../../../layout/keep-error-on-server.ts";
import { WorkingProvider } from "../../../../pieces/working.tsx";
import { RecipeUnavailable, RecipeView } from "../../../../recipes/recipe-view.tsx";
import { deleteRecipeForm, getRecipe } from "../../../../recipes/recipes.functions.ts";
import { signInFor } from "../../../../recipes/recipes.ts";
import { searchServings, servingsShown } from "../../../../recipes/scale.ts";

// An unknown recipe and another user's are the same not-found page.
export const Route = createFileRoute("/$lang/recipes/$id/")({
  params: {
    parse: ({ lang, id }) => {
      const language = parseLanguage(lang);
      if (!language) throw notFound();
      return { lang: language, id };
    },
  },
  // ?servings= shows the recipe for another number (issue #162): only a whole
  // number is kept; whether it is in range needs the recipe, so the page
  // checks it (servingsShown). A change of it on the same recipe re-renders
  // the page with no loader call, which browser/servings.spec.ts holds.
  validateSearch: (search: Record<string, unknown>): { servings?: number } => {
    const servings = searchServings(search.servings);
    return servings === undefined ? {} : { servings };
  },
  loader: async ({ params, location }) => {
    const { state, origin, account } = await getRecipe({ data: { id: params.id } });
    if (state.kind === "not-shown" || state.kind === "not-found") throw notFound();
    if (state.kind === "signed-out")
      throw redirect({ href: signInFor(params.lang, location.pathname) });
    return { state, origin, account, app: { navigation: "none" } as const };
  },
  onError: keepErrorOnServer,
  head: ({ params, loaderData }) => {
    if (!loaderData) return {};
    const messages = messagesFor(params.lang);
    const { state } = loaderData;
    return pageHead(params.lang, loaderData.origin, {
      path: `/recipes/${params.id}`,
      title:
        state.kind === "ok" ? `${state.recipe.title} · ${messages.appName}` : messages.recipesTitle,
      description: messages.recipeDescription,
    });
  },
  component: RecipePage,
});

function RecipePage() {
  const { lang } = Route.useParams();
  const { state } = Route.useLoaderData();
  const search = Route.useSearch();
  const navigate = Route.useNavigate();
  const messages = messagesFor(lang);
  const own = state.kind === "ok" ? state.recipe.servings : null;
  // The entry is replaced, so "back" leaves the recipe instead of undoing taps;
  // the recipe's own number is the page with no search.
  const onServings = (servings: number) =>
    navigate({
      search: servings === own ? {} : { servings },
      replace: true,
      resetScroll: false,
    });
  return state.kind === "ok" ? (
    <WorkingProvider>
      <RecipeView
        lang={lang}
        messages={messages}
        recipe={state.recipe}
        servings={servingsShown(search.servings, own)}
        onServings={onServings}
        deleteAction={deleteRecipeForm.url}
      />
    </WorkingProvider>
  ) : (
    <RecipeUnavailable messages={messages} kind={state.kind} />
  );
}
