import { createFileRoute, notFound, redirect } from "@tanstack/react-router";
import { useEffect } from "react";
import { pageHead } from "../../../../../head.ts";
import { messagesFor, parseLanguage } from "../../../../../i18n/i18n.ts";
import { keepErrorOnServer } from "../../../../../layout/keep-error-on-server.ts";
import {
  type CookAt,
  cookScreen,
  cookSearch,
  cookSearchFor,
} from "../../../../../recipes/cook-screens.ts";
import { CookView } from "../../../../../recipes/cook-view.tsx";
import { RecipeUnavailable } from "../../../../../recipes/recipe-view.tsx";
import { getRecipe } from "../../../../../recipes/recipes.functions.ts";
import { signInFor } from "../../../../../recipes/recipes.ts";
import { servingsShown } from "../../../../../recipes/scale.ts";
import { keepScreenOn } from "../../../../../recipes/screen-on.ts";

// The cooking mode: one step per screen, the address the whole state
// (cook-screens.ts). Answers as the recipe's page does, and not found for a
// recipe with no steps. A change of screen on the same recipe re-renders the
// page with no loader call, which browser/cook.spec.ts holds.
export const Route = createFileRoute("/$lang/recipes/$id/cook/")({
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
    if (state.kind === "ok" && state.recipe.steps.length === 0) throw notFound();
    // No account: a cooking screen has no avatar, only "Salir".
    return { state, origin, app: { navigation: false, cooking: true } as const };
  },
  onError: keepErrorOnServer,
  head: ({ params, loaderData }) => {
    if (!loaderData) return {};
    const messages = messagesFor(params.lang);
    const { state } = loaderData;
    return pageHead(params.lang, loaderData.origin, {
      path: `/recipes/${params.id}/cook`,
      title:
        state.kind === "ok"
          ? `${messages.cookTitle.replace("{title}", state.recipe.title)} · ${messages.appName}`
          : messages.recipesTitle,
      description: messages.cookDescription,
    });
  },
  component: CookPage,
});

function CookPage() {
  const { lang } = Route.useParams();
  const { state } = Route.useLoaderData();
  const search = Route.useSearch();
  const navigate = Route.useNavigate();
  const messages = messagesFor(lang);
  // The screen kept on while the cooking mode is open, let go on leaving it.
  useEffect(() => keepScreenOn(navigator.wakeLock, document), []);
  if (state.kind !== "ok") return <RecipeUnavailable messages={messages} kind={state.kind} />;
  const recipe = state.recipe;
  const servings = servingsShown(search.servings, recipe.servings);
  const screen = cookScreen(recipe, search.step);
  if (!screen) return null;
  // The entry is replaced, so "back" leaves the cooking mode in one go.
  const onGo = (at: CookAt) =>
    navigate({ search: cookSearchFor(at, servings, recipe.servings), replace: true });
  return (
    <CookView
      lang={lang}
      messages={messages}
      recipe={recipe}
      servings={servings}
      screen={screen}
      onGo={onGo}
    />
  );
}
