import { expect, handle, ingredientsOn, rowsReady, seedRecipe, test } from "./fixtures.ts";

const save = async (page: import("@playwright/test").Page) => {
  await page.getByRole("button", { name: "Guardar receta" }).click();
  await expect(page.getByRole("heading", { name: "Orden" })).toBeVisible();
};

// A row's menu, from the keyboard and the mouse: "Subir", "Bajar" and "Quitar"
// change the saved recipe's order, and a press outside closes it.
test("moves and removes rows from their menu", async ({ page, account }) => {
  const id = await seedRecipe(account, {
    title: "Orden",
    ingredients: ["uno", "dos", "tres", "cuatro"],
    steps: ["Mezclar."],
  });
  await page.goto(`/es/recipes/${id}/edit`);
  await rowsReady(page);

  // The keyboard: Enter opens the menu on "Bajar", Enter moves "uno" down.
  await handle(page, 1).focus();
  await page.keyboard.press("Enter");
  const menu = page.getByRole("menu");
  await expect(menu.getByRole("menuitem", { name: "Bajar" })).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("status").filter({ hasText: "ahora el 2 de 4" })).toHaveCount(1);
  await page.keyboard.press("Escape");
  await expect(menu).toHaveCount(0);

  // The mouse: "cuatro" up one place, then "tres" removed.
  await handle(page, 4).click();
  await page.getByRole("menuitem", { name: "Subir" }).click();
  await handle(page, 4).click();
  await page.getByRole("menuitem", { name: "Quitar" }).click();
  await expect(menu).toHaveCount(0);

  await save(page);
  expect(await ingredientsOn(page)).toEqual(["dos", "uno", "cuatro"]);
});

test("a press outside closes a row's menu", async ({ page, account }) => {
  const id = await seedRecipe(account, {
    title: "Orden",
    ingredients: ["uno", "dos"],
    steps: ["Mezclar."],
  });
  await page.goto(`/es/recipes/${id}/edit`);
  await rowsReady(page);
  await handle(page, 1).click();
  await expect(page.getByRole("menu")).toBeVisible();
  await page.getByRole("heading", { name: "Editar la receta" }).click();
  await expect(page.getByRole("menu")).toHaveCount(0);
});

// Safari doesn't focus a clicked button (MDN, <button>, "Clicking and focus"):
// a press on a menu item blurs the focused item to nowhere. Emulated here, as
// #157's review did; the item's click must still land.
test("a menu item still answers when a press gives it no focus, as in Safari", async ({
  page,
  account,
}) => {
  await page.addInitScript(() => {
    document.addEventListener(
      "mousedown",
      (event) => {
        if (!(event.target instanceof Element) || !event.target.closest('[role="menuitem"]'))
          return;
        event.preventDefault();
        if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
      },
      true,
    );
  });
  const id = await seedRecipe(account, {
    title: "Orden",
    ingredients: ["uno", "dos"],
    steps: ["Mezclar."],
  });
  await page.goto(`/es/recipes/${id}/edit`);
  await rowsReady(page);
  await handle(page, 1).click();
  await page.getByRole("menuitem", { name: "Bajar" }).click();
  await save(page);
  expect(await ingredientsOn(page)).toEqual(["dos", "uno"]);
});
