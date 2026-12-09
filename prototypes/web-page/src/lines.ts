// Usage: pnpm -C prototypes/web-page lines <absolute folder> [--seed <number>]
// Reads pages.json from the folder `measure` wrote, turns each Recipe's
// recipeYield and durations into the app's servings and time, and splits
// every ingredient line into quantity, unit and name. Writes the owner's
// blind sheet, marks.csv, with a random 100 lines and, apart, marks-key.csv
// with what the sheet hides. Sends no request.

import { readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { parseArgs } from "node:util";
import { fail, outsideRepo, printHeader, share, table } from "./cli.ts";
import { writeCsv } from "./csv.ts";
import {
  FEATURES,
  type Feature,
  featuresOf,
  type Rule,
  servingsOf,
  splitLine,
  timeOf,
} from "./to-app-shape.ts";
import type { Form, FoundRecipe, Page } from "./types.ts";

const USAGE = "Usage: pnpm -C prototypes/web-page lines <absolute folder> [--seed <number>]";
const SHEET_SIZE = 100;

const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: { seed: { type: "string" } },
});
const [folderArg, ...extra] = positionals;
if (extra.length > 0) fail(USAGE);
const folder = outsideRepo(folderArg, USAGE);
const pages: Page[] = JSON.parse(await readFile(join(folder, "pages.json"), "utf8"));
const seed = values.seed === undefined ? Math.floor(Math.random() * 2 ** 31) : Number(values.seed);
if (!Number.isInteger(seed)) fail(USAGE);

printHeader("this machine, from pages.json; no request", pages, [`Seed: ${seed}`]);

/** The recipes of one form only, so a page that gives the same recipe twice counts it once. */
function recipesOf(page: Page): FoundRecipe[] {
  const forms: Form[] = ["json-ld", "microdata", "rdfa"];
  const form = forms.find((candidate) => page.recipes.some((recipe) => recipe.form === candidate));
  return page.recipes.filter((recipe) => recipe.form === form);
}

const recipes = pages.flatMap((page) => recipesOf(page).map((recipe) => ({ page, recipe })));

// ---- Servings and time

console.log(`## Servings, from recipeYield, on ${recipes.length} recipes\n`);
const servings = recipes.map(({ recipe }) => servingsOf(recipe.recipeYield));
table(
  ["Result", "Recipes"],
  [
    [
      "A whole number of 1 or more",
      share(servings.filter((value) => value.kind === "number").length, recipes.length),
    ],
    ["A range, not turned into one", servings.filter((value) => value.kind === "range").length],
    ["No number in it", servings.filter((value) => value.kind === "none").length],
    ["No recipeYield", servings.filter((value) => value.kind === "missing").length],
  ],
);

console.log(`## Time, from the durations, on ${recipes.length} recipes\n`);
const times = recipes.map(({ recipe }) =>
  timeOf(recipe.totalTime, recipe.prepTime, recipe.cookTime),
);
const fromCount = (from: string) =>
  times.filter((value) => value.kind === "number" && value.from === from).length;
table(
  ["Result", "Recipes"],
  [
    ["Minutes, from totalTime", share(fromCount("totalTime"), recipes.length)],
    ["Minutes, from prepTime plus cookTime", fromCount("prep+cook")],
    ["Minutes, from prepTime alone (no cookTime)", fromCount("prep")],
    ["Minutes, from cookTime alone (no prepTime)", fromCount("cook")],
    [
      "A duration that isn't ISO 8601, or is zero",
      times.filter((value) => value.kind === "not-read").length,
    ],
    ["No duration", times.filter((value) => value.kind === "missing").length],
  ],
);

// ---- Ingredient lines

type Line = {
  id: number;
  page: number;
  language: string;
  line: string;
  quantity: string | null;
  unit: string | null;
  name: string;
  rule: Rule;
  features: Feature[];
};

const lines: Line[] = recipes
  .flatMap(({ page, recipe }) =>
    recipe.ingredients.map((line) => ({
      page: page.number,
      language: page.resolvedLanguage,
      line,
    })),
  )
  .map((entry, index) => {
    const { rule, ...split } = splitLine(entry.line);
    return { id: index + 1, ...entry, ...split, rule, features: featuresOf(entry.line) };
  });
await writeFile(join(folder, "lines.json"), `${JSON.stringify(lines, null, 2)}\n`);

console.log(`## Ingredient lines: ${lines.length}, from ${recipes.length} recipes\n`);
const languages = [...new Set(lines.map((line) => line.language))].sort();
table(
  [
    "Language",
    "Lines",
    ...(["leading", "leading-no-unit", "trailing", "to-taste", "none"] as Rule[]),
  ],
  languages.map((language) => {
    const own = lines.filter((line) => line.language === language);
    return [
      language,
      own.length,
      ...(["leading", "leading-no-unit", "trailing", "to-taste", "none"] as Rule[]).map(
        (rule) => own.filter((line) => line.rule === rule).length,
      ),
    ];
  }),
);
table(
  ["Feature", "Lines with it"],
  FEATURES.map((feature) => [
    feature,
    lines.filter((line) => line.features.includes(feature)).length,
  ]),
);

// ---- The blind sheet

/** mulberry32: a small seeded generator, so the same seed draws the same lines. */
function random(state: number): () => number {
  let a = state >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const next = random(seed);
const drawn = [...lines];
for (let i = drawn.length - 1; i > 0; i--) {
  const j = Math.floor(next() * (i + 1));
  [drawn[i], drawn[j]] = [drawn[j] as Line, drawn[i] as Line];
}
const sheet = drawn.slice(0, SHEET_SIZE).map((line, index) => ({ row: index + 1, line }));

// The sheet shows the line and its split, never the rule that made it.
await writeCsv(
  join(folder, "marks.csv"),
  ["row", "line", "quantity", "unit", "name", "mark"],
  sheet.map(({ row, line }) => [
    row,
    line.line,
    line.quantity ?? "",
    line.unit ?? "",
    line.name,
    "",
  ]),
);
await writeCsv(
  join(folder, "marks-key.csv"),
  ["row", "id", "page", "language", "rule", "features"],
  sheet.map(({ row, line }) => [
    row,
    line.id,
    line.page,
    line.language,
    line.rule,
    line.features.join(" "),
  ]),
);
console.log(
  `marks.csv holds ${sheet.length} lines drawn with seed ${seed}: mark each \`right\` or \`wrong\` in its last column, then run \`marks\`. Its key is in marks-key.csv; don't open it before marking.`,
);
