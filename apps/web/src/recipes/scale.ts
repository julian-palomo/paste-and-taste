// A recipe shown for another number of servings (DESIGN.md, section 10, "A
// recipe"; issue #162). Pure, so tests run it on Node: the page derives what
// it shows from the address's ?servings= and these functions. Nothing is
// saved: the recipe stays as written.

type Ingredient = { name: string; quantity: string | null; unit: string | null };
type Amount = { value: number; fraction: boolean };

const VULGAR: Record<string, number> = {
  "½": 1 / 2,
  "⅓": 1 / 3,
  "⅔": 2 / 3,
  "¼": 1 / 4,
  "¾": 3 / 4,
};
// The fractions a scaled amount written as one may come back as.
const FRACTIONS: [number, string][] = [
  [1 / 2, "1/2"],
  [1 / 3, "1/3"],
  [2 / 3, "2/3"],
  [1 / 4, "1/4"],
  [3 / 4, "3/4"],
];
// Within a hundredth, an amount is a whole number, or one of FRACTIONS.
const CLOSE = 0.01;

// A recipe's language is a BCP 47 tag, a region included ("es-ES", "es-MX"):
// its first subtag, in lower case, decides the marks.
const isSpanish = (language: string) => language.split("-")[0]?.toLowerCase() === "es";

// A whole number or a decimal, with the recipe's own marks: in a Spanish
// recipe a point followed by exactly three digits is a thousands mark
// ("1.000" is a thousand), in an English one the comma; any other point or
// comma is a decimal mark (the owner, 10 Dec 2026). A number that starts
// with 0 is never a grouped thousand: "0.250" is a quarter.
function readNumber(text: string, language: string): number | null {
  const thousands = isSpanish(language)
    ? /^[1-9]\d{0,2}(?:\.\d{3})+$/
    : /^[1-9]\d{0,2}(?:,\d{3})+$/;
  if (thousands.test(text)) return Number(text.replace(/[.,]/g, ""));
  if (/^\d+$/.test(text)) return Number(text);
  if (/^\d+[.,]\d+$/.test(text)) return Number(text.replace(",", "."));
  return null;
}

// What a quantity reads as, or null when it isn't one number: a whole
// number, a decimal, a/b, w a/b, or ½ ⅓ ⅔ ¼ ¾ alone or after a whole number.
// `fraction` says it was written as one, so it may come back as one.
export function readAmount(text: string, language: string): Amount | null {
  const written = text.trim();
  if (written === "") return null;
  const vulgar = /^(\d+)?\s*([½⅓⅔¼¾])$/.exec(written);
  if (vulgar)
    return { value: Number(vulgar[1] ?? 0) + (VULGAR[vulgar[2] ?? ""] ?? 0), fraction: true };
  const mixed = /^(\d+)\s+(\d+)\/(\d+)$/.exec(written);
  if (mixed && Number(mixed[3]) > 0) {
    return { value: Number(mixed[1]) + Number(mixed[2]) / Number(mixed[3]), fraction: true };
  }
  const simple = /^(\d+)\/(\d+)$/.exec(written);
  if (simple && Number(simple[2]) > 0) {
    return { value: Number(simple[1]) / Number(simple[2]), fraction: true };
  }
  const number = readNumber(written, language);
  return number === null ? null : { value: number, fraction: false };
}

// A scaled amount written back, in order: a whole number; for an amount
// written as a fraction, a whole number and a half, a third, two thirds, a
// quarter or three quarters; otherwise a decimal of at most three
// significant figures with the recipe's own decimal mark and no thousands
// separator. toPrecision takes the larger value on a tie: 1.125 is "1.13".
function formatAmount(value: number, fraction: boolean, language: string): string {
  const whole = Math.round(value);
  if (Math.abs(value - whole) < CLOSE) return String(whole);
  if (fraction) {
    const units = Math.floor(value);
    const found = FRACTIONS.find(([part]) => Math.abs(value - units - part) < CLOSE);
    if (found) return units > 0 ? `${units} ${found[1]}` : found[1];
  }
  const decimal = String(Number(value.toPrecision(3)));
  return isSpanish(language) ? decimal.replace(".", ",") : decimal;
}

// A range, "2-3" or "2–3": each end read on its own, the dash kept.
const RANGE = /^(.+?)\s*([-–])\s*(.+)$/;

const readsAsNumber = (quantity: string, language: string) => {
  const range = RANGE.exec(quantity.trim());
  if (range) {
    return (
      readAmount(range[1] ?? "", language) !== null && readAmount(range[3] ?? "", language) !== null
    );
  }
  return readAmount(quantity, language) !== null;
};

// A quantity for `to` servings instead of `from`. At the recipe's own number,
// or when it doesn't read as a number, it comes back exactly as written.
export function scaleQuantity(
  quantity: string | null,
  from: number,
  to: number,
  language: string,
): string | null {
  if (quantity === null || from === to) return quantity;
  const scale = (amount: Amount) =>
    formatAmount((amount.value * to) / from, amount.fraction, language);
  const range = RANGE.exec(quantity.trim());
  if (range) {
    const low = readAmount(range[1] ?? "", language);
    const high = readAmount(range[3] ?? "", language);
    return low && high ? `${scale(low)}${range[2]}${scale(high)}` : quantity;
  }
  const amount = readAmount(quantity, language);
  return amount ? scale(amount) : quantity;
}

// The ingredients for `to` servings, unit and name untouched, and whether
// a quantity was left as written because it isn't a number: the page then
// says so. An ingredient with no quantity doesn't count, and neither does the
// recipe's own number. A recipe with no servings is shown as written.
export function scaledIngredients<I extends Ingredient>(
  ingredients: I[],
  from: number | null,
  to: number | null,
  language: string,
): { ingredients: I[]; unchanged: boolean } {
  if (from === null || to === null || from === to) return { ingredients, unchanged: false };
  return {
    ingredients: ingredients.map((ingredient) => ({
      ...ingredient,
      quantity: scaleQuantity(ingredient.quantity, from, to, language),
    })),
    unchanged: ingredients.some(
      ({ quantity }) =>
        quantity !== null && quantity.trim() !== "" && !readsAsNumber(quantity, language),
    ),
  };
}

// The numbers a recipe can be shown for: 1 to 99, or to its own when larger.
export function servingsRange(own: number): { min: number; max: number } {
  return { min: 1, max: Math.max(99, own) };
}

// ?servings= as the route reads it: a whole number, or nothing.
export function searchServings(value: unknown): number | undefined {
  if (typeof value === "number") return Number.isInteger(value) ? value : undefined;
  if (typeof value === "string" && /^\d+$/.test(value)) return Number(value);
  return undefined;
}

// The number the page shows: the address's, when it is in range, else the
// recipe's own, which shows the recipe as written. None with no servings.
export function servingsShown(search: number | undefined, own: number | null): number | null {
  if (own === null) return null;
  if (search === undefined) return own;
  const { min, max } = servingsRange(own);
  return search >= min && search <= max ? search : own;
}
