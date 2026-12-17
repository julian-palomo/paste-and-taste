// The made-up account and recipes the README's screenshots show. Written for
// this script: no real user's address, account or recipe. Each recipe has its
// icon chosen, so the list shows five drawings whatever the guess would pick.
// The first is the one whose page and form are captured. Its icon, title,
// facts, ingredients and steps must all fit above the bottom navigation of a
// 390 × 844 screen: two ingredients and two one-line steps do, and a third
// ingredient pushes the last step under it.

export const README_ADDRESS = "readme@example.com";

type Ingredient = { name: string; quantity: string | null; unit: string | null };

export type ReadmeRecipe = {
  title: string;
  servings: number;
  time: number;
  icon: "aubergine" | "avocado" | "mushroom" | "tomato" | "lemon";
  ingredients: Ingredient[];
  steps: string[];
};

const item = (name: string, quantity: string | null = null, unit: string | null = null) => ({
  name,
  quantity,
  unit,
});

export const README_RECIPES: readonly ReadmeRecipe[] = [
  {
    title: "Tostas de tomate",
    servings: 2,
    time: 10,
    icon: "tomato",
    ingredients: [item("pan", "4", "rebanadas"), item("tomates maduros", "2")],
    steps: ["Tuesta el pan.", "Ralla el tomate por encima."],
  },
  {
    title: "Pisto",
    servings: 4,
    time: 45,
    icon: "aubergine",
    ingredients: [
      item("berenjena", "1"),
      item("calabacín", "1"),
      item("pimiento rojo", "1"),
      item("cebolla", "1"),
      item("tomate triturado", "400", "g"),
    ],
    steps: [
      "Pica la cebolla y el pimiento y póchalos a fuego medio.",
      "Añade la berenjena y el calabacín en dados y cocina 15 minutos.",
      "Incorpora el tomate y deja que reduzca hasta que espese.",
    ],
  },
  {
    title: "Guacamole",
    servings: 2,
    time: 10,
    icon: "avocado",
    ingredients: [
      item("aguacates", "2"),
      item("lima", "1"),
      item("cebolla morada", "½"),
      item("cilantro"),
    ],
    steps: ["Machaca los aguacates.", "Añade la cebolla picada, el cilantro y el zumo de lima."],
  },
  {
    title: "Crema de champiñones",
    servings: 4,
    time: 30,
    icon: "mushroom",
    ingredients: [
      item("champiñones", "500", "g"),
      item("puerro", "1"),
      item("caldo de verduras", "750", "ml"),
    ],
    steps: [
      "Rehoga el puerro y los champiñones.",
      "Cubre con el caldo y cuece 20 minutos.",
      "Tritura hasta que quede fina.",
    ],
  },
  {
    title: "Bizcocho de limón",
    servings: 8,
    time: 50,
    icon: "lemon",
    ingredients: [
      item("huevos", "3"),
      item("azúcar", "150", "g"),
      item("harina", "200", "g"),
      item("limón", "1"),
    ],
    steps: [
      "Bate los huevos con el azúcar.",
      "Añade la ralladura y el zumo del limón, y la harina.",
      "Hornea 35 minutos a 180 °C.",
    ],
  },
];
