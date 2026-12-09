import { describe, expect, it } from "vitest";
import { messagesFor } from "../src/i18n/i18n.ts";
import { readRecipeForm, toRecipeInput } from "../src/recipes/recipe-form.ts";
import {
  addRow,
  type IngredientValues,
  menuItems,
  menuKeys,
  moveRow,
  positionText,
  postedRows,
  type Row,
  readRows,
  removeRow,
  type StepValues,
  startingRows,
} from "../src/recipes/row-order.ts";

const ingredient = (key: string, name: string): Row<IngredientValues> => ({
  key,
  values: { quantity: "", unit: "", name },
});
const step = (key: string, text: string): Row<StepValues> => ({ key, values: { text } });

// What the API gets from a form whose lists post these rows, with JavaScript:
// numbered by their place on screen, with no "Nº" field.
function sent(
  ingredients: Row<IngredientValues>[],
  steps: Row<StepValues>[] = [step("s", "Mix.")],
) {
  const form = new FormData();
  form.set("title", "Tortilla");
  for (const [name, value] of [
    ...postedRows("ingredient", ingredients),
    ...postedRows("step", steps),
  ]) {
    form.set(name, value);
  }
  return toRecipeInput(readRecipeForm(form), "es");
}

const names = (input: ReturnType<typeof sent>) => input.ingredients.map((row) => row.name);
const three = [ingredient("a", "huevos"), ingredient("b", "patatas"), ingredient("c", "aceite")];

describe("moving a row from its menu, as the keyboard does", () => {
  it("sends the rows in their new order", () => {
    expect(names(sent(moveRow(three, 0, 1)))).toEqual(["patatas", "huevos", "aceite"]);
    expect(names(sent(moveRow(three, 2, 0)))).toEqual(["aceite", "huevos", "patatas"]);
  });

  it("posts each row under its place on screen, with no Nº field", () => {
    const posted = postedRows("ingredient", moveRow(three, 0, 1)).map(([name]) => name);

    expect(posted).toContain("ingredient-name-0");
    expect(posted.some((name) => name.includes("-order-"))).toBe(false);
  });

  it("says the row's new place, in each language", () => {
    expect(positionText(messagesFor("es"), "ingredient", 3, 2, 5)).toBe(
      "Ingrediente 3, ahora el 2 de 5",
    );
    expect(positionText(messagesFor("en"), "step", 1, 2, 4)).toBe("Step 1, now 2 of 4");
  });

  it("offers Subir and Bajar only where the row can go", () => {
    expect(menuItems(0, 3)).toEqual(["down", "remove"]);
    expect(menuItems(1, 3)).toEqual(["up", "down", "remove"]);
    expect(menuItems(2, 3)).toEqual(["up", "remove"]);
    expect(menuItems(0, 1)).toEqual(["remove"]);
  });

  it("moves between the menu's items with the arrows, Home and End, and closes on Escape", () => {
    expect(menuKeys("ArrowDown", 0, 3)).toBe(1);
    expect(menuKeys("ArrowDown", 2, 3)).toBe(0);
    expect(menuKeys("ArrowUp", 0, 3)).toBe(2);
    expect(menuKeys("Home", 2, 3)).toBe(0);
    expect(menuKeys("End", 0, 3)).toBe(2);
    expect(menuKeys("Escape", 1, 3)).toBe("close");
    expect(menuKeys("a", 1, 3)).toBeUndefined();
  });
});

describe("adding and removing a row", () => {
  it("adds an empty row at the end, sent once filled, and focuses it", () => {
    const added = addRow(three, ingredient("new-1", ""));

    expect(added.rows).toHaveLength(4);
    expect(added.focus).toBe(3);
    const filled = added.rows.map((row) =>
      row.key === "new-1" ? ingredient(row.key, "sal") : row,
    );
    expect(names(sent(filled))).toEqual(["huevos", "patatas", "aceite", "sal"]);
  });

  it("removes a row from what is sent, and focuses a row that is still there", () => {
    const middle = removeRow(three, 1);
    expect(names(sent(middle.rows))).toEqual(["huevos", "aceite"]);
    // The row now in its place.
    expect(middle.focus).toBe(1);

    // The last: the one before.
    expect(removeRow(three, 2).focus).toBe(1);
    // The only row: the list's add button.
    expect(removeRow([three[0] as Row<IngredientValues>], 0)).toEqual({ rows: [], focus: "add" });
  });
});

describe("the rows kept once the page hydrates", () => {
  const empty = (key: string) => ingredient(key, "");

  it("keeps the filled rows and drops the empty ones, with their first render's keys", () => {
    const rows = [three[0], empty("1"), three[1], empty("3")] as Row<IngredientValues>[];

    expect(startingRows("ingredient", rows).map((row) => row.key)).toEqual(["a", "b"]);
  });

  it("keeps the first row of a list with no filled row, as a new recipe's", () => {
    const rows = [empty("0"), empty("1"), empty("2")];

    expect(startingRows("ingredient", rows).map((row) => row.key)).toEqual(["0"]);
    expect(startingRows("step", [step("0", ""), step("1", "")]).map((row) => row.key)).toEqual([
      "0",
    ]);
  });

  it("reads each row's current values, so text typed before hydration counts", () => {
    const typed: Record<string, string> = { "ingredient-name-1": "sal" };
    const read = (name: string) => typed[name] ?? "";

    const rows = readRows("ingredient", 3, read);

    expect(rows.map((values) => values.name)).toEqual(["", "sal", ""]);
    expect(
      startingRows(
        "ingredient",
        rows.map((values, i) => ({ key: String(i), values })),
      ).map((row) => row.key),
    ).toEqual(["1"]);
  });
});
