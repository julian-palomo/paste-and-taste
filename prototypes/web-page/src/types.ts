// What the scripts pass between them. `pages.json`, which `measure` writes to
// the folder outside the repo and `lines` reads, holds a list of `Page`.

export const KINDS = ["recipe", "several-recipes", "long-post", "not-a-recipe", "walled"] as const;
export type Kind = (typeof KINDS)[number];

export const LANGUAGES = ["es", "en"] as const;
export type Language = (typeof LANGUAGES)[number];

/** One line of the owner's sample. `number` is its line in the file, the page's only name in any output. */
export type SamplePage = {
  number: number;
  url: string;
  kind: Kind | null;
  language: Language | null;
};

/** What `robots.txt` says for the page's path: RFC 9309, sections 2.2 and 2.3.1. */
export type RobotsAnswer = "allowed" | "disallowed" | "no-file" | "unreachable";

/** Where a `Recipe` was found in the HTML. */
export type Form = "json-ld" | "microdata" | "rdfa";

/** How the JSON-LD held it: its own object, inside `@graph`, in a top-level list, or deeper. */
export type JsonLdPlace = "top" | "graph" | "list" | "nested";

export type InstructionsShape = "text" | "text-list" | "HowToStep" | "HowToSection" | "other";

/** A schema.org `Recipe` as the page gives it, before the app's shape. */
export type FoundRecipe = {
  form: Form;
  /** JSON-LD only. */
  place: JsonLdPlace | null;
  /** JSON-LD only: `@type` was a list, such as ["Recipe", "NewsArticle"]. */
  typeList: boolean;
  name: string | null;
  ingredients: string[];
  /** The page used the older `ingredients` property instead of `recipeIngredient`. */
  ingredientsLegacy: boolean;
  steps: string[];
  instructionsShape: InstructionsShape | null;
  recipeYield: (string | number)[];
  totalTime: string | null;
  prepTime: string | null;
  cookTime: string | null;
  /** The shape `image` and `author` came in (text, ImageObject, Person, a list…), not their values. */
  image: string | null;
  inLanguage: string | null;
  author: string | null;
  /** Microdata and RDFa: values the scanner found named but couldn't read. */
  notRead: number;
};

export type Fetched = {
  status: number | null;
  contentType: string | null;
  bytes: number;
  ms: number;
  redirects: number;
  /** Whether a redirect led to another host. */
  crossHost: boolean;
  /** The caps of `fetch-page.ts`, when one stopped the read. */
  capped: "size" | "time" | null;
  /** `cf-mitigated: challenge`, or a status that refuses: 401, 402, 403 or 429. */
  refused: "challenge" | "status" | null;
  setsCookie: boolean;
  error: string | null;
};

export type Page = SamplePage & {
  robots: RobotsAnswer;
  fetched: Fetched;
  html: boolean;
  /** The sample's language, else the Recipe's `inLanguage`, else `<html lang>`. */
  resolvedLanguage: Language | "other" | "unknown";
  recipes: FoundRecipe[];
  usable: boolean;
  /** Characters of readable text, for a page a model would take; null otherwise. */
  textChars: number | null;
};
