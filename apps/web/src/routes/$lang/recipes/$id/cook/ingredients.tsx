import { createFileRoute, notFound, redirect } from "@tanstack/react-router";
import { useEffect } from "react";
import { pageHead } from "../../../../../head.ts";
import { messagesFor, parseLanguage } from "../../../../../i18n/i18n.ts";
import { keepErrorOnServer } from "../../../../../layout/keep-error-on-server.ts";
import { cookIngredientsPage, cookSearch } from "../../../../../recipes/cook-screens.ts";
import { CookIngredientsPage } from "../../../../../recipes/cook-view.tsx";
import { RecipeUnavailable } from "../../../../../recipes/recipe-view.tsx";
import { getRecipe } from "../../../../../recipes/recipes.functions.ts";
import { signInFor } from "../../../../../recipes/recipes.ts";
import { servingsShown } from "../../../../../recipes/scale.ts";
import { keepScreenOn } from "../../../../../recipes/screen-on.ts";

// A cooking step's ingredients as a page of their own, for a browser with no
// JavaScript; with it, "Ingredientes" opens them in a sheet over the step. Not
// found for a recipe with no steps, or no ingredients to show.
export const Route = createFileRoute("/$lang/recipes/$id/cook/ingredients")({
  params: {
    parse: ({ lang, id }) => {
      const language = parseLanguage(lang);
      if (!language) throw notFound();
      return { lang: language, id };
    },
  },
  validateSearch: cookSearch,
  loader: async ({ params, location }) => {
    const { state, origin } = await getRecipe({ data: { id: params.id } });
    if (state.kind === "not-shown" || state.kind === "not-found") throw notFound();
    if (state.kind === "signed-out") {
      throw redirect({ href: signInFor(params.lang, location.pathname + location.searchStr) });
    }
    if (state.kind === "ok" && !cookIngredientsPage(state.recipe)) throw notFound();
    return { state, origin, app: { navigation: false, cooking: true } as const };
  },
  onError: keepErrorOnServer,
  head: ({ params, loaderData }) => {
    if (!loaderData) return {};
    const messages = messagesFor(params.lang);
    const { state } = loaderData;
    return pageHead(params.lang, loaderData.origin, {
      path: `/recipes/${params.id}/cook/ingredients`,
      title:
        state.kind === "ok"
          ? `${messages.cookIngredients}: ${state.recipe.title} · ${messages.appName}`
          : messages.recipesTitle,
      description: messages.cookDescription,
    });
  },
  component: CookIngredientsRoute,
});

function CookIngredientsRoute() {
  const { lang } = Route.useParams();
  const { state } = Route.useLoaderData();
  const search = Route.useSearch();
  const messages = messagesFor(lang);
  useEffect(() => keepScreenOn(navigator.wakeLock, document), []);
  if (state.kind !== "ok") return <RecipeUnavailable messages={messages} kind={state.kind} />;
  return (
    <CookIngredientsPage
      lang={lang}
      messages={messages}
      recipe={state.recipe}
      servings={servingsShown(search.servings, state.recipe.servings)}
      step={search.step}
    />
  );
}
