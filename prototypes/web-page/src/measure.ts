// Usage: pnpm -C prototypes/web-page measure <absolute path to the sample> --out <absolute folder>
// Fetches each page of the owner's sample once, from this machine, and
// measures what it gives with no model. Writes pages.json and the readable
// text of each page a model would take to --out, outside the repo, and prints
// tables that name pages by their line number, never by link or host.

import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { parseArgs } from "node:util";
import { fail, median, outsideRepo, printHeader, share, table } from "./cli.ts";
import { getPage, PAUSE_ANY_MS, PAUSE_SAME_HOST_MS, USER_AGENT } from "./fetch-page.ts";
import { CLAUDE, costUsd, type Estimate, GEMINI, tokensFor } from "./prices.ts";
import { readRobots, robotsAnswer } from "./robots.ts";
import { readSample } from "./sample.ts";
import { findRecipes, isUsable } from "./structured-data.ts";
import { KINDS, type Kind, LANGUAGES, type Page, type SamplePage } from "./types.ts";
import { visibleText } from "./visible-text.ts";

const USAGE =
  "Usage: pnpm -C prototypes/web-page measure <absolute path to the sample> --out <absolute folder>";

const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: { out: { type: "string" } },
});
const [samplePath, ...extra] = positionals;
if (!samplePath || extra.length > 0) fail(USAGE);
const out = outsideRepo(values.out, USAGE);
const sample = await readSample(outsideRepo(samplePath, USAGE)).catch((error: unknown) =>
  fail(`Could not read the sample: ${error instanceof Error ? error.message : String(error)}`),
);
if (sample.length === 0) fail("The sample has no pages.");
await mkdir(join(out, "text"), { recursive: true });

printHeader("this machine", sample, [
  `User-Agent: ${USER_AGENT}`,
  `Pause: ${PAUSE_ANY_MS / 1000} s between requests, ${PAUSE_SAME_HOST_MS / 1000} s to the same host, one at a time; robots.txt once per host`,
]);

/** One page per host in turn, so no host gets two pages in a row while another waits. */
function roundRobin(pages: SamplePage[]): SamplePage[] {
  const byHost = new Map<string, SamplePage[]>();
  for (const page of pages) {
    const host = new URL(page.url).host;
    byHost.set(host, [...(byHost.get(host) ?? []), page]);
  }
  const queues = [...byHost.values()];
  const ordered: SamplePage[] = [];
  while (queues.some((queue) => queue.length > 0)) {
    for (const queue of queues) {
      const next = queue.shift();
      if (next) ordered.push(next);
    }
  }
  return ordered;
}

const isModelKind = (kind: Kind | null) => kind !== "not-a-recipe" && kind !== "walled";

/**
 * How many recipes a page holds: counted within each form and the largest
 * taken, since a page may give the same recipe as JSON-LD and as microdata.
 */
const recipeCount = (page: Page) =>
  Math.max(
    0,
    ...(["json-ld", "microdata", "rdfa"] as const).map(
      (form) => page.recipes.filter((recipe) => recipe.form === form).length,
    ),
  );

const robotsByOrigin = new Map<string, { status: number | null; text: string | null }>();
const pages: Page[] = [];
for (const entry of roundRobin(sample)) {
  const url = new URL(entry.url);
  let robots = robotsByOrigin.get(url.origin);
  if (!robots) {
    robots = await readRobots(url.origin);
    robotsByOrigin.set(url.origin, robots);
  }
  const { fetched, text } = await getPage(entry.url);
  const html = text !== null && /html/i.test(fetched.contentType ?? "");
  const found = html
    ? findRecipes(text)
    : { recipes: [], jsonLd: { blocks: 0, unparsed: 0 }, htmlLang: null };
  const usable = found.recipes.some(isUsable);
  const fromRecipe = found.recipes
    .find((recipe) => recipe.inLanguage)
    ?.inLanguage?.slice(0, 2)
    .toLowerCase();
  const tag = entry.language ?? fromRecipe ?? found.htmlLang;
  const resolvedLanguage = tag === "es" || tag === "en" ? tag : tag ? "other" : "unknown";
  let textChars: number | null = null;
  if (html && !usable && isModelKind(entry.kind)) {
    const readable = visibleText(text);
    textChars = readable.length;
    await writeFile(join(out, "text", `${entry.number}.txt`), readable);
  }
  pages.push({
    ...entry,
    robots: robotsAnswer(robots, url.pathname + url.search),
    fetched,
    html,
    resolvedLanguage,
    recipes: found.recipes,
    usable,
    textChars,
  });
  console.error(`page ${entry.number}: ${fetched.status ?? fetched.error}`);
}
pages.sort((a, b) => a.number - b.number);
await writeFile(join(out, "pages.json"), `${JSON.stringify(pages, null, 2)}\n`);

// ---- Each page

const kb = (bytes: number) => (bytes / 1024).toFixed(0);
const s = (ms: number) => (ms / 1000).toFixed(1);
console.log("## Each page\n");
table(
  [
    "Page",
    "Kind",
    "Language",
    "Status",
    "KB",
    "s",
    "Redirects",
    "Refused",
    "Cookie set",
    "robots.txt",
    "Recipe forms",
    "Recipes",
    "Usable",
  ],
  pages.map((page) => [
    page.number,
    page.kind ?? "-",
    page.resolvedLanguage,
    page.fetched.status ?? page.fetched.error ?? "-",
    kb(page.fetched.bytes),
    s(page.fetched.ms),
    `${page.fetched.redirects}${page.fetched.crossHost ? " (other host)" : ""}`,
    page.fetched.refused ?? (page.fetched.capped ? `cap: ${page.fetched.capped}` : "-"),
    page.fetched.setsCookie ? "yes" : "no",
    page.robots,
    [
      ...new Set(
        page.recipes.map((recipe) =>
          recipe.place ? `${recipe.form} (${recipe.place})` : recipe.form,
        ),
      ),
    ].join(", ") || "none",
    recipeCount(page),
    page.usable ? "yes" : "no",
  ]),
);

// ---- By kind

type Group = [name: string, pages: Page[]];
const groups: Group[] = (
  [
    ["all", pages],
    ...KINDS.map((kind): Group => [kind, pages.filter((page) => page.kind === kind)]),
    ["kind not given", pages.filter((page) => page.kind === null)],
  ] satisfies Group[]
).filter(([, group]) => group.length > 0);

const answered = (page: Page) =>
  page.fetched.status !== null && page.fetched.status >= 200 && page.fetched.status < 300;
console.log("## What a page gives with no model, by kind\n");
table(
  [
    "Kind",
    "Pages",
    "Answered 2xx",
    "Refused or challenged",
    "With a Recipe",
    "Title, ingredients and steps all there",
  ],
  groups.map(([name, group]) => [
    name,
    group.length,
    group.filter(answered).length,
    group.filter((page) => page.fetched.refused !== null).length,
    share(group.filter((page) => page.recipes.length > 0).length, group.length),
    share(group.filter((page) => page.usable).length, group.length),
  ]),
);

// ---- Where the Recipe sits, and each property's shape

const withRecipe = pages.filter((page) => page.recipes.length > 0);
const firstOf = (page: Page) => page.recipes.find(isUsable) ?? page.recipes[0];
console.log(`## The Recipe on the ${withRecipe.length} pages that have one\n`);
const count = (values: string[]) =>
  [...new Set(values)]
    .sort()
    .map((value) => `${value} ${values.filter((v) => v === value).length}`)
    .join(", ") || "-";
table(
  ["Question", "Answer (pages)"],
  [
    [
      "Forms present",
      count(withRecipe.flatMap((page) => [...new Set(page.recipes.map((recipe) => recipe.form))])),
    ],
    [
      "JSON-LD place",
      count(
        withRecipe.flatMap((page) => [
          ...new Set(page.recipes.flatMap((recipe) => (recipe.place ? [recipe.place] : []))),
        ]),
      ),
    ],
    [
      "@type a list",
      String(withRecipe.filter((page) => page.recipes.some((recipe) => recipe.typeList)).length),
    ],
    ["More than one Recipe", String(withRecipe.filter((page) => recipeCount(page) > 1).length)],
    [
      "Microdata or RDFa values not read",
      String(
        withRecipe.reduce(
          (sum, page) => sum + page.recipes.reduce((n, recipe) => n + recipe.notRead, 0),
          0,
        ),
      ),
    ],
  ],
);

type Property = { name: string; shape: (page: Page) => string | null };
const recipe = (page: Page) => firstOf(page);
const properties: Property[] = [
  { name: "name", shape: (page) => (recipe(page)?.name ? "text" : null) },
  {
    name: "recipeIngredient",
    shape: (page) => {
      const found = recipe(page);
      if (!found || found.ingredients.length === 0) return null;
      return found.ingredientsLegacy ? "list (as `ingredients`)" : "list";
    },
  },
  { name: "recipeInstructions", shape: (page) => recipe(page)?.instructionsShape ?? null },
  {
    name: "recipeYield",
    shape: (page) => ((recipe(page)?.recipeYield.length ?? 0) > 0 ? "present" : null),
  },
  { name: "totalTime", shape: (page) => (recipe(page)?.totalTime ? "present" : null) },
  { name: "prepTime", shape: (page) => (recipe(page)?.prepTime ? "present" : null) },
  { name: "cookTime", shape: (page) => (recipe(page)?.cookTime ? "present" : null) },
  { name: "image", shape: (page) => recipe(page)?.image ?? null },
  { name: "inLanguage", shape: (page) => (recipe(page)?.inLanguage ? "present" : null) },
  { name: "author", shape: (page) => recipe(page)?.author ?? null },
];
table(
  ["Property", "Pages with it", "Shapes"],
  properties.map((property) => {
    const shapes = withRecipe
      .map(property.shape)
      .filter((shape): shape is string => shape !== null);
    return [property.name, share(shapes.length, withRecipe.length), count(shapes)];
  }),
);

// ---- robots.txt

console.log(
  "## robots.txt for each page's path (counted, not legal advice; every page was fetched)\n",
);
table(
  ["Kind", "Allowed", "Disallowed", "No file (4xx)", "Unreachable (5xx or no answer)"],
  groups.map(([name, group]) => [
    name,
    group.filter((page) => page.robots === "allowed").length,
    group.filter((page) => page.robots === "disallowed").length,
    group.filter((page) => page.robots === "no-file").length,
    group.filter((page) => page.robots === "unreachable").length,
  ]),
);

// ---- Sizes and times, for the caps the real import needs

const ok = pages.filter(answered);
const sizes = ok.map((page) => page.fetched.bytes);
const times = ok.map((page) => page.fetched.ms);
console.log(`## Size and time of the ${ok.length} pages that answered 2xx\n`);
table(
  ["Measure", "Median", "Largest"],
  [
    ["KB", kb(median(sizes) ?? 0), kb(Math.max(0, ...sizes))],
    ["Seconds, redirects and body included", s(median(times) ?? 0), s(Math.max(0, ...times))],
  ],
);
console.log(
  `Caps hit: size ${pages.filter((page) => page.fetched.capped === "size").length}, time ${pages.filter((page) => page.fetched.capped === "time").length}\n`,
);

// ---- What is left for a model

const forModel = pages.filter((page) => page.textChars !== null);
const outOfScope = pages.filter((page) => !page.usable && !isModelKind(page.kind));
console.log("## What is left for a model\n");
console.log(
  `Pages a model would take (no usable Recipe; kind neither not-a-recipe nor walled): ${forModel.length} of ${pages.length}. Counted apart, not-a-recipe or walled with no usable Recipe: ${outOfScope.length}.\n`,
);
const characters = forModel.map((page) => page.textChars ?? 0);
const row = (estimate: Estimate) => {
  const tokens = characters.map((chars) => tokensFor(estimate, chars));
  const total = tokens.reduce((sum, value) => sum + value, 0);
  const now = tokens.reduce((sum, value) => sum + costUsd(estimate, value), 0);
  const later = estimate.later
    ? tokens.reduce((sum, value) => sum + costUsd(estimate, value, true), 0)
    : null;
  return [
    estimate.model,
    median(tokens) ?? 0,
    Math.max(0, ...tokens),
    total,
    now.toFixed(4),
    later === null ? "-" : `${later.toFixed(4)} from ${estimate.later?.from}`,
  ];
};
table(
  ["Characters", "Median", "Largest", "Total"],
  [
    [
      "readable text",
      median(characters) ?? 0,
      Math.max(0, ...characters),
      characters.reduce((sum, value) => sum + value, 0),
    ],
  ],
);
table(
  ["Model", "Median tokens", "Largest", "Total tokens", "USD, all pages", "USD at the later price"],
  [row(GEMINI), row(CLAUDE)],
);
for (const estimate of [GEMINI, CLAUDE]) {
  console.log(
    `- ${estimate.model}: tokens by ${estimate.tokenRule}; prices from ${estimate.source}, read ${estimate.read}.`,
  );
}
console.log(
  "- Each page's cost adds 1,000 output tokens, assumed for one recipe as structured output. No call was made.",
);
console.log(
  `\nLanguages counted: ${LANGUAGES.join(", ")}, other, unknown. pages.json is in --out.`,
);
