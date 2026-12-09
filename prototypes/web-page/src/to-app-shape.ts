// From a page's schema.org values to the app's shape
// (apps/api/src/recipes/recipe.ts): servings and time as whole numbers of 1
// or more, and each ingredient as { quantity, unit, name }, the first two
// text that may be missing. Hand-written rules, in Spanish and English.

// ---- Servings, from recipeYield

export type Servings =
  | { kind: "number"; value: number }
  | { kind: "range" }
  | { kind: "none" }
  | { kind: "missing" };

const RANGE = /\d+\s*(?:-|–|—|\/|\ba\b|\bto\b|\bo\b|\bor\b)\s*\d+/i;

/** The first value that gives a whole number of 1 or more; a range is counted, not turned into one. */
export function servingsOf(values: (string | number)[]): Servings {
  if (values.length === 0) return { kind: "missing" };
  let range = false;
  for (const value of values) {
    if (typeof value === "number") {
      if (Number.isInteger(value) && value >= 1) return { kind: "number", value };
      continue;
    }
    if (RANGE.test(value)) {
      range = true;
      continue;
    }
    const number = /\d+/.exec(value);
    if (number && Number(number[0]) >= 1) return { kind: "number", value: Number(number[0]) };
  }
  return range ? { kind: "range" } : { kind: "none" };
}

// ---- Time, from ISO 8601 durations

const DURATION =
  /^P(?:(\d+(?:\.\d+)?)Y)?(?:(\d+(?:\.\d+)?)M)?(?:(\d+(?:\.\d+)?)W)?(?:(\d+(?:\.\d+)?)D)?(?:T(?:(\d+(?:\.\d+)?)H)?(?:(\d+(?:\.\d+)?)M)?(?:(\d+(?:\.\d+)?)S)?)?$/i;

/** Minutes in an ISO 8601 duration, or null when it isn't one or holds years or months. */
function minutesIn(value: string | null): number | null {
  if (value === null) return null;
  const match = DURATION.exec(value.trim());
  if (!match || value.trim().toUpperCase() === "P" || value.trim().toUpperCase() === "PT")
    return null;
  const [, years, months, weeks, days, hours, minutes, seconds] = match.map((part) =>
    Number(part ?? 0),
  );
  if (years || months) return null;
  return (
    (weeks ?? 0) * 10080 +
    (days ?? 0) * 1440 +
    (hours ?? 0) * 60 +
    (minutes ?? 0) +
    (seconds ?? 0) / 60
  );
}

export type Time =
  | { kind: "number"; from: "totalTime" | "prep+cook" | "prep" | "cook"; value: number }
  | { kind: "not-read" }
  | { kind: "missing" };

/** `totalTime`, else `prepTime` plus `cookTime`, as whole minutes of 1 or more. */
export function timeOf(total: string | null, prep: string | null, cook: string | null): Time {
  if (total === null && prep === null && cook === null) return { kind: "missing" };
  const whole = (minutes: number) => Math.round(minutes);
  const totalMinutes = minutesIn(total);
  if (totalMinutes !== null && whole(totalMinutes) >= 1) {
    return { kind: "number", from: "totalTime", value: whole(totalMinutes) };
  }
  const prepMinutes = minutesIn(prep);
  const cookMinutes = minutesIn(cook);
  if (prepMinutes !== null && cookMinutes !== null && whole(prepMinutes + cookMinutes) >= 1) {
    return { kind: "number", from: "prep+cook", value: whole(prepMinutes + cookMinutes) };
  }
  if (prepMinutes !== null && cook === null && whole(prepMinutes) >= 1) {
    return { kind: "number", from: "prep", value: whole(prepMinutes) };
  }
  if (cookMinutes !== null && prep === null && whole(cookMinutes) >= 1) {
    return { kind: "number", from: "cook", value: whole(cookMinutes) };
  }
  return { kind: "not-read" };
}

// ---- Ingredient lines

export type Split = { quantity: string | null; unit: string | null; name: string };

/** Which rule split a line: kept apart from the owner's sheet, so the marks are blind to it. */
export type Rule = "leading" | "leading-no-unit" | "trailing" | "to-taste" | "none";

export const FEATURES = ["fraction", "range", "to-taste", "bracket-note", "no-number"] as const;
export type Feature = (typeof FEATURES)[number];

const FRACTION_CHARS = "½¼¾⅓⅔⅛⅜⅝⅞";
const NUMBER = `(?:\\d+(?:[.,]\\d+)?\\s*[${FRACTION_CHARS}]|\\d+\\s+\\d+\\s*\\/\\s*\\d+|\\d+\\s*\\/\\s*\\d+|\\d+(?:[.,]\\d+)?|[${FRACTION_CHARS}])`;
const QUANTITY = `${NUMBER}(?:\\s*(?:-|–|—|a|to|o|or)\\s*${NUMBER})?`;

/** Words that are a quantity only when a unit follows them: "una pizca", "a pinch". */
const WORD_NUMBERS = "un|una|uno|medio|media|dos|tres|cuatro|a|an|one|two|three|half";

/** Each unit with its plural and short forms; a final dot is allowed after any. */
const UNITS = [
  "kilogramos?|kilograms?|kilos?|kgs?",
  "gramos?|grams?|grammes?|grs?|g",
  "miligramos?|milligrams?|mg",
  "mililitros?|milliliters?|millilitres?|ml",
  "centilitros?|cl",
  "decilitros?|dl",
  "litros?|liters?|litres?|lts?|l",
  "cucharaditas?|cditas?|cdtas?|cucharillas?|teaspoons?|tsps?",
  "cucharadas?|cdas?|cucharas?|tablespoons?|tbsps?|tbs|tbl",
  "tazas?|cups?|vasos?|glasses",
  "fl\\.?\\s*oz|onzas?|ounces?|oz",
  "libras?|pounds?|lbs?",
  "pints?|quarts?|gallons?",
  "pizcas?|pinch(?:es)?|puñados?|handfuls?|chorritos?|chorros?|splash(?:es)?|dash(?:es)?",
  "dientes?|cloves?|latas?|cans?|tins?|botes?|jars?|tarros?",
  "sobres?|packets?|packages?|paquetes?",
  "rodajas?|slices?|lonchas?|rebanadas?|trozos?|pieces?|piezas?",
  "ramitas?|sprigs?|hojas?|leaves|manojos?|bunch(?:es)?|sticks?",
  "unidades?|uds?|cubitos?|cubes?",
].join("|");

const LEADING = new RegExp(
  `^(${QUANTITY}|(?:${WORD_NUMBERS})(?=\\s+(?:${UNITS})\\b))\\s*(?:(${UNITS})\\.?(?![\\p{L}]))?\\s*(?:(?:de|of)\\s+)?(.*)$`,
  "iu",
);
const TRAILING = new RegExp(
  `^(.*?\\p{L}.*?)[\\s:,\\-–—]+(${QUANTITY})\\s*(?:(${UNITS})\\.?)?$`,
  "iu",
);
const TO_TASTE = /\b(?:al gusto|a gusto|to taste|c\/s|cantidad suficiente|as needed)\b/i;

/** Splits one line; `rule` says which rule did it. */
export function splitLine(raw: string): Split & { rule: Rule } {
  const line = raw
    .replace(/^[\s\-–—•*·]+/, "")
    .replace(/\s+/g, " ")
    .trim();
  const leading = LEADING.exec(line);
  if (leading?.[1] && (leading[3] ?? "").trim() !== "") {
    const unit = leading[2] ?? null;
    return {
      quantity: leading[1].trim(),
      unit,
      name: (leading[3] ?? "").trim(),
      rule: unit === null ? "leading-no-unit" : "leading",
    };
  }
  if (TO_TASTE.test(line)) return { quantity: null, unit: null, name: line, rule: "to-taste" };
  const trailing = TRAILING.exec(line);
  if (trailing?.[1] && trailing[2]) {
    return {
      quantity: trailing[2].trim(),
      unit: trailing[3] ?? null,
      name: trailing[1].trim(),
      rule: "trailing",
    };
  }
  return { quantity: null, unit: null, name: line, rule: "none" };
}

/** What a line holds, read from its text alone, for the table of what fails. */
export function featuresOf(line: string): Feature[] {
  const features: Feature[] = [];
  if (new RegExp(`[${FRACTION_CHARS}]|\\d\\s*\\/\\s*\\d`).test(line)) features.push("fraction");
  if (
    new RegExp(`${NUMBER}\\s*(?:-|–|—|\\ba\\b|\\bto\\b|\\bo\\b|\\bor\\b)\\s*${NUMBER}`, "i").test(
      line,
    )
  ) {
    features.push("range");
  }
  if (TO_TASTE.test(line)) features.push("to-taste");
  if (/[()[\]]/.test(line)) features.push("bracket-note");
  if (!new RegExp(`\\d|[${FRACTION_CHARS}]`).test(line)) features.push("no-number");
  return features;
}
