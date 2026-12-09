import { type Language, languages, type Messages, messagesFor } from "./i18n/i18n.ts";

// The viewport: the page laid out to the full screen, under the notch and
// the home indicator, so env(safe-area-inset-*) holds their size for what
// sits near an edge (src/styles/app.css). WebKit, "Designing Websites for
// iPhone X": https://webkit.org/blog/7929/designing-websites-for-iphone-x/
export const VIEWPORT = "width=device-width, initial-scale=1, viewport-fit=cover";

// Each page's address after the language, and the keys of its title and
// description.
const pages = {
  home: { path: "", title: "title", description: "description" },
  health: { path: "/health", title: "title", description: "description" },
  building: { path: "", title: "buildingTitle", description: "buildingDescription" },
  recipes: { path: "/recipes", title: "recipesTitle", description: "recipesDescription" },
  newRecipe: { path: "/recipes/new", title: "newRecipeTitle", description: "newRecipeDescription" },
  showcase: { path: "/showcase", title: "showcaseTitle", description: "showcaseDescription" },
  signIn: { path: "/sign-in", title: "signInTitle", description: "signInDescription" },
  privacy: { path: "/privacy", title: "privacyTitle", description: "privacyDescription" },
  account: { path: "/account", title: "accountTitle", description: "accountDescription" },
  accountDelete: {
    path: "/account/delete",
    title: "accountDeleteTitle",
    description: "accountDeleteDescription",
  },
  accountDeleted: {
    path: "/account/deleted",
    title: "accountDeletedTitle",
    description: "accountDeletedDescription",
  },
} as const satisfies Record<
  string,
  { path: string; title: keyof Messages; description: keyof Messages }
>;

// A page's <head>: its title and description in its language, and an
// hreflang link to its address in each language, plus a default for anyone
// else: "/" for the home, which sends each visitor to their language, and the
// English address for any other page. Search engines want those links
// absolute, so they are built from the origin.
// A page is a key of the table above, or, when its address and title depend on
// its data (a recipe's), its own path and texts, already in its language.
type OwnPage = { path: string; title: string; description: string };

export function pageHead(lang: Language, origin: string, page: keyof typeof pages | OwnPage) {
  const messages = messagesFor(lang);
  const { path, title, description } =
    typeof page === "string"
      ? {
          path: pages[page].path,
          title: messages[pages[page].title],
          description: messages[pages[page].description],
        }
      : page;
  return {
    meta: [{ title }, { name: "description", content: description }],
    links: [
      ...languages.map((language) => ({
        rel: "alternate",
        hrefLang: language,
        href: `${origin}/${language}${path}`,
      })),
      {
        rel: "alternate",
        hrefLang: "x-default",
        href: path === "" ? `${origin}/` : `${origin}/en${path}`,
      },
    ],
  };
}
