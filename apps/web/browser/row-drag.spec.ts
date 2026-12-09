import { expect, handle, ingredientsOn, rowsReady, seedRecipe, test } from "./fixtures.ts";

type Page = import("@playwright/test").Page;

const ingredients = ["uno", "dos", "tres", "cuatro", "cinco"];
const middle = async (page: Page, row: number) => {
  const box = await handle(page, row).boundingBox();
  if (!box) throw new Error(`no handle for row ${row}`);
  return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
};
// Picks a row up by its handle and moves it past the 6 px that make a drag.
// Rows 1 to 3 are first brought to the middle of the screen, clear of the
// bands near its edges where the page scrolls during a drag.
const pickUp = async (page: Page, row: number) => {
  await handle(page, 2).evaluate((element) => element.scrollIntoView({ block: "center" }));
  const from = await middle(page, row);
  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  await page.mouse.move(from.x, from.y + 12, { steps: 3 });
  return from;
};
const save = async (page: Page) => {
  await page.getByRole("button", { name: "Guardar receta" }).click();
  await expect(page.getByRole("heading", { name: "Arrastrar" })).toBeVisible();
};
const editing = async (page: Page, account: { email: string; cookie: string }) => {
  const id = await seedRecipe(account, { title: "Arrastrar", ingredients, steps: ["Mezclar."] });
  await page.goto(`/es/recipes/${id}/edit`);
  await rowsReady(page);
};

test("a row dragged with the mouse lands in its new place, and the saved recipe keeps it", async ({
  page,
  account,
}) => {
  await editing(page, account);
  const from = await pickUp(page, 1);
  const to = await middle(page, 3);
  await page.mouse.move(from.x, to.y + 10, { steps: 10 });

  // While it is held, its floated labels cut the border with the card's colour.
  const cut = await page
    .getByRole("textbox", { name: "Ingrediente Ingrediente 1", exact: true })
    .evaluate((input) => {
      const text = (input as HTMLInputElement).labels?.[0]?.querySelector("span");
      return text ? getComputedStyle(text).backgroundImage : "";
    });
  // Both halves the card's colour: on the page they'd be the page's and the field's.
  const [top, bottom, ...rest] = cut.match(/rgb\([^)]*\)/g) ?? [];
  expect(cut).toMatch(/^linear-gradient\(/);
  expect(rest).toEqual([]);
  expect(top).toBeDefined();
  expect(top).toBe(bottom);

  await page.mouse.up();
  await save(page);
  expect(await ingredientsOn(page)).toEqual(["dos", "tres", "uno", "cuatro", "cinco"]);
});

test("a row dragged past a neighbour and back stays where it started", async ({
  page,
  account,
}) => {
  await editing(page, account);
  const from = await pickUp(page, 1);
  const past = await middle(page, 3);
  await page.mouse.move(from.x, past.y + 10, { steps: 10 });
  // Back to a little below where it was taken, still short of the next row's
  // middle: its own place, not the next one.
  await page.mouse.move(from.x, from.y + 20, { steps: 10 });
  await page.mouse.up();
  await save(page);
  expect(await ingredientsOn(page)).toEqual(ingredients);
});

test("a row dropped on the × is removed from the saved recipe", async ({ page, account }) => {
  await editing(page, account);
  await pickUp(page, 2);
  const remove = page.getByText("×", { exact: true });
  await expect(page.getByText("Suelta aquí para quitarlo")).toBeVisible();
  // The × rises into place: aim at it once its entrance has finished.
  await remove.evaluate(async (element) => {
    const animations = element.closest(".animate-rise")?.getAnimations({ subtree: true }) ?? [];
    await Promise.all(animations.map((animation) => animation.finished));
  });
  const box = await remove.boundingBox();
  if (!box) throw new Error("no ×");
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2, { steps: 15 });
  await page.mouse.up();
  await expect(page.getByText("Suelta aquí para quitarlo")).toHaveCount(0);
  await save(page);
  expect(await ingredientsOn(page)).toEqual(["uno", "tres", "cuatro", "cinco"]);
});
