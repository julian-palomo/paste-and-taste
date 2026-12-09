// Finds schema.org `Recipe` objects in a page's HTML, with no HTML parser:
// JSON-LD is parsed whole; microdata and RDFa are found by their attributes
// and their values read by a small scanner, whose misses are counted.

import { plainText } from "./entities.ts";
import type { FoundRecipe, InstructionsShape, JsonLdPlace } from "./types.ts";

type Json = string | number | boolean | null | Json[] | { [key: string]: Json };
type JsonObject = { [key: string]: Json };

const isObject = (value: Json | undefined): value is JsonObject =>
  typeof value === "object" && value !== null && !Array.isArray(value);

const asList = (value: Json | undefined): Json[] =>
  value === undefined || value === null ? [] : Array.isArray(value) ? value : [value];

/** `Recipe`, `schema:Recipe` or `http(s)://schema.org/Recipe`. */
const isRecipeType = (type: string) => /(^|[/:])Recipe$/.test(type);

function typesOf(node: JsonObject): string[] {
  return asList(node["@type"]).filter((type): type is string => typeof type === "string");
}

/** A string value as text: tags taken out, references decoded, whitespace collapsed. */
function text(value: Json | undefined): string | null {
  if (typeof value === "number") return String(value);
  if (typeof value !== "string") return null;
  const clean = plainText(value);
  return clean === "" ? null : clean;
}

function texts(value: Json | undefined): string[] {
  return asList(value)
    .map((item) => text(item))
    .filter((item): item is string => item !== null);
}

/** The shape of a value that may be a string, an object with a `@type`, or a list of either. */
function shapeOf(value: Json | undefined): string | null {
  const items = asList(value);
  if (items.length === 0) return null;
  const shapes = new Set(
    items.map((item) =>
      typeof item === "string"
        ? "text"
        : isObject(item)
          ? (typesOf(item)[0] ?? "object")
          : typeof item,
    ),
  );
  const one = [...shapes].join("+");
  return items.length > 1 ? `list of ${one}` : one;
}

/** Steps from `recipeInstructions`: plain text, a list of text, `HowToStep`, or `HowToSection` holding steps. */
function instructionsOf(value: Json | undefined): {
  steps: string[];
  shape: InstructionsShape | null;
} {
  const items = asList(value);
  if (items.length === 0) return { steps: [], shape: null };
  if (typeof value === "string") {
    // One string may hold every step, one per line or paragraph.
    const steps = value
      .split(/<\/?(?:p|li|br)[^>]*>|\n/i)
      .map((part) => plainText(part))
      .filter((part) => part !== "");
    return { steps, shape: "text" };
  }
  const steps: string[] = [];
  let sections = false;
  let howToSteps = false;
  let other = false;
  const visit = (item: Json) => {
    if (typeof item === "string") {
      const step = text(item);
      if (step) steps.push(step);
      return;
    }
    if (!isObject(item)) {
      other = true;
      return;
    }
    const types = typesOf(item);
    if (types.includes("HowToSection")) {
      sections = true;
      for (const inner of asList(item.itemListElement)) visit(inner);
    } else if (types.includes("HowToStep") || item.text !== undefined) {
      howToSteps = true;
      const step = text(item.text) ?? text(item.name);
      if (step) steps.push(step);
    } else if (item.itemListElement !== undefined) {
      for (const inner of asList(item.itemListElement)) visit(inner);
    } else {
      other = true;
    }
  };
  for (const item of items) visit(item);
  const shape: InstructionsShape = sections
    ? "HowToSection"
    : howToSteps
      ? "HowToStep"
      : other
        ? "other"
        : "text-list";
  return { steps, shape };
}

function fromJsonLd(node: JsonObject, place: JsonLdPlace): FoundRecipe {
  const legacy = node.recipeIngredient === undefined && node.ingredients !== undefined;
  const { steps, shape } = instructionsOf(node.recipeInstructions);
  const yields = asList(node.recipeYield).filter(
    (item): item is string | number => typeof item === "string" || typeof item === "number",
  );
  return {
    form: "json-ld",
    place,
    typeList: typesOf(node).length > 1,
    name: text(node.name),
    ingredients: texts(legacy ? node.ingredients : node.recipeIngredient),
    ingredientsLegacy: legacy,
    steps,
    instructionsShape: shape,
    recipeYield: yields.map((item) => (typeof item === "string" ? plainText(item) : item)),
    totalTime: text(node.totalTime),
    prepTime: text(node.prepTime),
    cookTime: text(node.cookTime),
    image: shapeOf(node.image),
    inLanguage: text(node.inLanguage),
    author: shapeOf(node.author),
    notRead: 0,
  };
}

/** Every Recipe in a JSON-LD block, and where in it each was. */
function recipesInJsonLd(root: Json): FoundRecipe[] {
  const found: FoundRecipe[] = [];
  const visit = (value: Json, place: JsonLdPlace, depth: number) => {
    if (depth > 8) return;
    if (Array.isArray(value)) {
      for (const item of value) visit(item, depth === 0 ? "list" : place, depth + 1);
      return;
    }
    if (!isObject(value)) return;
    if (typesOf(value).some(isRecipeType)) {
      found.push(fromJsonLd(value, place));
      return;
    }
    for (const [key, inner] of Object.entries(value)) {
      if (key === "@graph") visit(inner, "graph", depth + 1);
      else if (typeof inner === "object" && inner !== null) visit(inner, "nested", depth + 1);
    }
  };
  visit(root, "top", 0);
  return found;
}

type JsonLdCount = { blocks: number; unparsed: number };

function jsonLdBlocks(html: string): { recipes: FoundRecipe[]; count: JsonLdCount } {
  const recipes: FoundRecipe[] = [];
  const count: JsonLdCount = { blocks: 0, unparsed: 0 };
  const pattern =
    /<script\b[^>]*type\s*=\s*["']?application\/ld\+json["']?[^>]*>([\s\S]*?)<\/script>/gi;
  for (const match of html.matchAll(pattern)) {
    count.blocks++;
    const body = (match[1] ?? "")
      .replace(/^\s*<!--/, "")
      .replace(/-->\s*$/, "")
      .replace(/^\s*\/\/\s*<!\[CDATA\[/, "")
      .replace(/\/\/\s*\]\]>\s*$/, "");
    try {
      recipes.push(...recipesInJsonLd(JSON.parse(body) as Json));
    } catch {
      count.unparsed++;
    }
  }
  return { recipes, count };
}

/**
 * The value of each element that names `property` with `attribute` (itemprop
 * or property), inside one recipe's HTML: its `content` attribute, else its
 * text up to the matching close tag. An element of the same name nested in
 * it can't be told apart, so its value counts as not read.
 */
function valuesOf(
  html: string,
  attribute: string,
  property: string,
): { values: string[]; notRead: number } {
  const values: string[] = [];
  let notRead = 0;
  const lower = html.toLowerCase();
  const open = new RegExp(
    `<([a-z][a-z0-9]*)\\b([^>]*\\b${attribute}\\s*=\\s*["'](?:[^"']*\\s)?(?:schema:)?${property}(?:\\s[^"']*)?["'][^>]*)>`,
    "gi",
  );
  for (const match of html.matchAll(open)) {
    const tag = (match[1] ?? "").toLowerCase();
    const attributes = match[2] ?? "";
    const content = /\bcontent\s*=\s*"([^"]*)"|\bcontent\s*=\s*'([^']*)'/i.exec(attributes);
    if (content) {
      const value = plainText(content[1] ?? content[2] ?? "");
      if (value) values.push(value);
      continue;
    }
    const start = (match.index ?? 0) + match[0].length;
    const close = lower.indexOf(`</${tag}>`, start);
    const inner = close < 0 ? null : html.slice(start, close);
    if (inner === null || new RegExp(`<${tag}\\b`, "i").test(inner)) {
      notRead++;
      continue;
    }
    const value = plainText(inner);
    if (value) values.push(value);
  }
  return { values, notRead };
}

/**
 * Microdata (`itemtype` ending schema.org/Recipe) or RDFa (`typeof` holding
 * Recipe). Each recipe's HTML runs from its own opening tag to the next
 * recipe's, or the end of the page: a scanner with no parser can't find
 * where its element closes.
 */
function fromAttributes(html: string, form: "microdata" | "rdfa"): FoundRecipe[] {
  const marker =
    form === "microdata"
      ? /<[a-z][a-z0-9]*\b[^>]*\bitemtype\s*=\s*["'][^"']*schema\.org\/Recipe["'][^>]*>/gi
      : /<[a-z][a-z0-9]*\b[^>]*\btypeof\s*=\s*["'](?:[^"']*\s)?(?:schema:)?Recipe(?:\s[^"']*)?["'][^>]*>/gi;
  const attribute = form === "microdata" ? "itemprop" : "property";
  const starts = [...html.matchAll(marker)].map((match) => match.index ?? 0);
  return starts.map((start, index) => {
    const part = html.slice(start, starts[index + 1] ?? html.length);
    let notRead = 0;
    const read = (property: string) => {
      const result = valuesOf(part, attribute, property);
      notRead += result.notRead;
      return result.values;
    };
    const ingredients = read("recipeIngredient");
    const legacy = ingredients.length === 0 ? read("ingredients") : [];
    const steps = read("recipeInstructions");
    const name = read("name")[0] ?? null;
    const first = (property: string) => read(property)[0] ?? null;
    return {
      form,
      place: null,
      typeList: false,
      name,
      ingredients: ingredients.length > 0 ? ingredients : legacy,
      ingredientsLegacy: ingredients.length === 0 && legacy.length > 0,
      steps,
      instructionsShape: steps.length === 0 ? null : steps.length === 1 ? "text" : "text-list",
      recipeYield: read("recipeYield"),
      totalTime: first("totalTime"),
      prepTime: first("prepTime"),
      cookTime: first("cookTime"),
      image: first("image") === null ? null : "named",
      inLanguage: first("inLanguage"),
      author: first("author") === null ? null : "named",
      notRead,
    };
  });
}

export type Found = { recipes: FoundRecipe[]; jsonLd: JsonLdCount; htmlLang: string | null };

export function findRecipes(html: string): Found {
  const { recipes, count } = jsonLdBlocks(html);
  const htmlLang =
    /<html\b[^>]*\blang\s*=\s*["']?([a-z]{2,3})/i.exec(html)?.[1]?.toLowerCase() ?? null;
  return {
    recipes: [...recipes, ...fromAttributes(html, "microdata"), ...fromAttributes(html, "rdfa")],
    jsonLd: count,
    htmlLang,
  };
}

/** A name, at least one ingredient and at least one step. */
export function isUsable(recipe: FoundRecipe): boolean {
  return recipe.name !== null && recipe.ingredients.length > 0 && recipe.steps.length > 0;
}
