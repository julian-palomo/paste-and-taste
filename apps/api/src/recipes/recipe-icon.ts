// A recipe's icon: one of the food drawings of docs/design/food/, named as its
// file, or `plate` when none fits. When the user hasn't chosen one, it is
// guessed from the ingredients each time the recipe is read.

type Language = "es" | "en";

// The words of each drawing, per language, matched as whole words with case
// and accents ignored. A drawing whose words contain another's comes first:
// within one ingredient the first drawing that matches wins, so "aceitunas sin
// hueso" is pitted olives and not a sprig. Keep the keys equal to the file
// names in docs/design/food/; test/recipe-icon.test.ts fails otherwise.
const ICON_WORDS = {
  aubergine: {
    es: ["berenjena", "berenjenas"],
    en: ["aubergine", "aubergines", "eggplant", "eggplants"],
  },
  avocado: { es: ["aguacate", "aguacates"], en: ["avocado", "avocados"] },
  bean: {
    es: [
      "alubia",
      "alubias",
      "judía",
      "judías",
      "frijol",
      "frijoles",
      "garbanzo",
      "garbanzos",
      "lenteja",
      "lentejas",
    ],
    en: ["bean", "beans", "chickpea", "chickpeas", "lentil", "lentils"],
  },
  bread: { es: ["pan"], en: ["bread"] },
  broccoli: { es: ["brócoli", "brécol"], en: ["broccoli"] },
  carrot: { es: ["zanahoria", "zanahorias"], en: ["carrot", "carrots"] },
  cheese: {
    es: ["queso", "quesos", "parmesano", "mozzarella"],
    en: ["cheese", "cheeses", "parmesan", "mozzarella"],
  },
  garlic: { es: ["ajo", "ajos"], en: ["garlic"] },
  lemon: { es: ["limón", "limones"], en: ["lemon", "lemons"] },
  mushroom: {
    es: ["champiñón", "champiñones", "seta", "setas"],
    en: ["mushroom", "mushrooms"],
  },
  "olives-pitted": { es: ["aceitunas sin hueso", "aceitunas deshuesadas"], en: ["pitted olives"] },
  "olives-sprig": { es: ["aceituna", "aceitunas"], en: ["olive", "olives"] },
  "pea-pod": { es: ["guisante", "guisantes"], en: ["pea", "peas"] },
  "red-onion": { es: ["cebolla", "cebollas"], en: ["onion", "onions"] },
  strawberry: { es: ["fresa", "fresas"], en: ["strawberry", "strawberries"] },
  tomato: { es: ["tomate", "tomates"], en: ["tomato", "tomatoes"] },
} satisfies Record<string, Record<Language, string[]>>;

type Drawing = keyof typeof ICON_WORDS;
export type Icon = Drawing | "plate";

export const ICONS: readonly Icon[] = [...(Object.keys(ICON_WORDS) as Drawing[]), "plate"];

// What is rarely a recipe's main ingredient: oil, salt, pepper, water, sugar,
// spices and herbs. Taken out of a name before it is matched, so "aceite de
// oliva" matches nothing and "tomates secos en aceite" is still a tomato. A
// phrase comes before the words it contains.
const SKIPPED_WORDS: Record<Language, string[]> = {
  es: [
    "aceite de oliva",
    "ajo en polvo",
    "cebolla en polvo",
    "aceite",
    "sal",
    "pimienta",
    "agua",
    "azúcar",
    "especias",
    "hierbas",
  ],
  en: [
    "olive oil",
    "garlic powder",
    "onion powder",
    "oil",
    "salt",
    "pepper",
    "water",
    "sugar",
    "spices",
    "herbs",
  ],
};

// Recipes often start with them, so they give their drawing only when no
// other ingredient matches one.
const WEAK: readonly Drawing[] = ["red-onion", "garlic"];

// Lower case, no accents, words split on anything that isn't a letter or a
// digit, and a space on each side, so a word is found as " word ".
function words(text: string): string {
  const plain = text.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
  return ` ${plain
    .split(/[^\p{L}\p{N}]+/u)
    .filter(Boolean)
    .join(" ")} `;
}

const DRAWINGS = (Object.keys(ICON_WORDS) as Drawing[]).map((drawing) => ({
  drawing,
  es: ICON_WORDS[drawing].es.map(words),
  en: ICON_WORDS[drawing].en.map(words),
}));

const SKIPPED = { es: SKIPPED_WORDS.es.map(words), en: SKIPPED_WORDS.en.map(words) };

function languageOf(tag: string): Language | undefined {
  const primary = tag.split("-")[0]?.toLowerCase();
  return primary === "es" || primary === "en" ? primary : undefined;
}

function drawingOf(name: string, language: Language): Drawing | undefined {
  let text = words(name);
  for (const skipped of SKIPPED[language]) {
    while (text.includes(skipped)) text = text.replace(skipped, " | ");
  }
  return DRAWINGS.find((entry) => entry[language].some((word) => text.includes(word)))?.drawing;
}

export function isIcon(value: string): value is Icon {
  return (ICONS as readonly string[]).includes(value);
}

// The first ingredient that matches a drawing, onion and garlic only when no
// other does; `plate` when none matches or the language has no words.
export function guessIcon(ingredients: { name: string }[], language: string): Icon {
  const known = languageOf(language);
  if (!known) return "plate";
  let weak: Drawing | undefined;
  for (const { name } of ingredients) {
    const drawing = drawingOf(name, known);
    if (drawing && !WEAK.includes(drawing)) return drawing;
    weak ??= drawing;
  }
  return weak ?? "plate";
}
