import aubergine from "../drawings/food/aubergine.svg?no-inline";
import avocado from "../drawings/food/avocado.svg?no-inline";
import bean from "../drawings/food/bean.svg?no-inline";
import bread from "../drawings/food/bread.svg?no-inline";
import broccoli from "../drawings/food/broccoli.svg?no-inline";
import carrot from "../drawings/food/carrot.svg?no-inline";
import cheese from "../drawings/food/cheese.svg?no-inline";
import garlic from "../drawings/food/garlic.svg?no-inline";
import lemon from "../drawings/food/lemon.svg?no-inline";
import mushroom from "../drawings/food/mushroom.svg?no-inline";
import olivesPitted from "../drawings/food/olives-pitted.svg?no-inline";
import olivesSprig from "../drawings/food/olives-sprig.svg?no-inline";
import peaPod from "../drawings/food/pea-pod.svg?no-inline";
import redOnion from "../drawings/food/red-onion.svg?no-inline";
import strawberry from "../drawings/food/strawberry.svg?no-inline";
import tomato from "../drawings/food/tomato.svg?no-inline";
import plate from "../drawings/utensils/plate.svg?no-inline";
import type { Messages } from "../i18n/i18n.ts";
import type { RecipeIconName, Tile } from "./recipe-icon.ts";
import { TILE_OF } from "./recipe-icon.ts";

// A recipe's icon: its drawing, decorative and hidden from screen readers,
// on its own tile. `?no-inline` keeps each a hashed file under /assets/,
// cached by public/_headers, where Vite would otherwise inline a drawing
// under 4 KiB as a data: URL (https://vite.dev/guide/assets).

const DRAWINGS: Record<RecipeIconName, string> = {
  tomato,
  carrot,
  aubergine,
  avocado,
  bean,
  bread,
  broccoli,
  cheese,
  garlic,
  lemon,
  mushroom,
  "olives-pitted": olivesPitted,
  "olives-sprig": olivesSprig,
  "pea-pod": peaPod,
  "red-onion": redOnion,
  strawberry,
  plate,
};

// Written out whole, so Tailwind finds each class in the source.
const TILES: Record<Tile, string> = {
  green: "bg-tile-green",
  peach: "bg-tile-peach",
  butter: "bg-tile-butter",
  blue: "bg-tile-blue",
  lilac: "bg-tile-lilac",
};

const SIZES = {
  row: { tile: "size-14 rounded-row", drawing: "size-10" },
  large: { tile: "size-28 rounded-card", drawing: "size-20" },
  choice: { tile: "aspect-square w-full rounded-row", drawing: "size-3/5" },
};

export function RecipeIcon({ icon, size }: { icon: RecipeIconName; size: keyof typeof SIZES }) {
  return (
    <span
      className={`inline-flex shrink-0 items-center justify-center ${SIZES[size].tile} ${TILES[TILE_OF[icon]]}`}
    >
      <img src={DRAWINGS[icon]} alt="" className={SIZES[size].drawing} />
    </span>
  );
}

// Each icon's name, in the interface's language.
const NAMES: Record<RecipeIconName, keyof Messages> = {
  tomato: "iconTomato",
  carrot: "iconCarrot",
  aubergine: "iconAubergine",
  avocado: "iconAvocado",
  bean: "iconBean",
  bread: "iconBread",
  broccoli: "iconBroccoli",
  cheese: "iconCheese",
  garlic: "iconGarlic",
  lemon: "iconLemon",
  mushroom: "iconMushroom",
  "olives-pitted": "iconOlivesPitted",
  "olives-sprig": "iconOlivesSprig",
  "pea-pod": "iconPeaPod",
  "red-onion": "iconRedOnion",
  strawberry: "iconStrawberry",
  plate: "iconPlate",
};

export function iconName(icon: RecipeIconName, messages: Messages): string {
  return messages[NAMES[icon]];
}
