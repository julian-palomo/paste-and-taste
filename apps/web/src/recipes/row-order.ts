import type { Messages } from "../i18n/i18n.ts";

// The recipe form's rows with JavaScript (DESIGN.md, section 10, the form):
// ordered on screen, moved from a handle's menu or by dragging, added with
// "Añadir" and removed with "Quitar". Pure, so tests run it on Node; the
// lists in form-rows.tsx and the drag in row-drag.ts call it.

export type RowKind = "ingredient" | "step";
export type IngredientValues = { quantity: string; unit: string; name: string };
export type StepValues = { text: string };
// A row's key is its first render's, so React never remounts a field the
// person is typing in; a row added later gets a new one.
export type Row<V> = { key: string; values: V };

const FIELDS = {
  ingredient: ["quantity", "unit", "name"],
  step: ["text"],
} as const;

export function moveRow<V>(rows: Row<V>[], from: number, to: number): Row<V>[] {
  const moved = [...rows];
  const [row] = moved.splice(from, 1);
  if (row) moved.splice(to, 0, row);
  return moved;
}

// The focus after a removal goes to a row that is still there: the one now
// in that place, else the one before, else the list's add button.
export function removeRow<V>(
  rows: Row<V>[],
  index: number,
): { rows: Row<V>[]; focus: number | "add" } {
  const left = rows.filter((_, i) => i !== index);
  if (left.length === 0) return { rows: left, focus: "add" };
  return { rows: left, focus: Math.min(index, left.length - 1) };
}

// An added row goes at the end, and its first field takes the focus.
export function addRow<V>(rows: Row<V>[], row: Row<V>): { rows: Row<V>[]; focus: number } {
  return { rows: [...rows, row], focus: rows.length };
}

export type MenuItem = "up" | "down" | "remove";

// "Subir" is absent on the first row and "Bajar" on the last.
export function menuItems(index: number, count: number): MenuItem[] {
  return [
    ...(index > 0 ? (["up"] as const) : []),
    ...(index < count - 1 ? (["down"] as const) : []),
    "remove",
  ];
}

// The menu's keyboard: the arrows go round, Home and End to the ends, Escape
// closes it. Any other key is the browser's.
export function menuKeys(
  key: string,
  current: number,
  count: number,
): number | "close" | undefined {
  switch (key) {
    case "ArrowDown":
      return (current + 1) % count;
    case "ArrowUp":
      return (current - 1 + count) % count;
    case "Home":
      return 0;
    case "End":
      return count - 1;
    case "Escape":
      return "close";
    default:
      return undefined;
  }
}

// What a screen reader hears after a move: "Ingrediente 3, ahora el 2 de 5".
export function positionText(
  messages: Messages,
  kind: RowKind,
  was: number,
  now: number,
  total: number,
): string {
  return messages.recipeFormPosition
    .replace(
      "{item}",
      kind === "ingredient" ? messages.recipeFormIngredient : messages.recipeFormStep,
    )
    .replace("{was}", String(was))
    .replace("{now}", String(now))
    .replace("{total}", String(total));
}

// What a list posts: each row under its place on screen, with no "Nº" field.
// readRecipeForm keeps rows with no number in their place, so the API gets
// them in screen order.
export function postedRows<V extends IngredientValues | StepValues>(
  kind: RowKind,
  rows: Row<V>[],
): [string, string][] {
  return rows.flatMap((row, i) =>
    FIELDS[kind].map(
      (field) =>
        [`${kind}-${field}-${i}`, (row.values as Record<string, string>)[field] ?? ""] as [
          string,
          string,
        ],
    ),
  );
}

// A list's rows as the page holds them now, typed text included, read
// through `read` (the field's current value by name).
export function readRows(
  kind: "ingredient",
  count: number,
  read: (name: string) => string,
): IngredientValues[];
export function readRows(kind: "step", count: number, read: (name: string) => string): StepValues[];
export function readRows(kind: RowKind, count: number, read: (name: string) => string) {
  return Array.from({ length: count }, (_, i) =>
    Object.fromEntries(FIELDS[kind].map((field) => [field, read(`${kind}-${field}-${i}`)])),
  );
}

const isEmpty = (values: IngredientValues | StepValues) =>
  Object.values(values).every((value) => value.trim() === "");

// A spare row is empty, unless it is the first row of a list that has no
// filled row: a new recipe keeps one row to type in, an edited one keeps
// its filled rows. The server's markup hides the same rows from the first
// paint, with scripts (spareRows).
export function spareRows(rows: (IngredientValues | StepValues)[]): boolean[] {
  const anyFilled = rows.some((values) => !isEmpty(values));
  return rows.map((values, i) => isEmpty(values) && (anyFilled || i > 0));
}

export function startingRows<V extends IngredientValues | StepValues>(
  _kind: RowKind,
  rows: Row<V>[],
): Row<V>[] {
  const spare = spareRows(rows.map((row) => row.values));
  return rows.filter((_, i) => !spare[i]);
}
