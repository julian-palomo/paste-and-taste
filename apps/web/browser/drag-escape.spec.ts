import { expect, handle, ingredientsOn, rowsReady, seedRecipe, test } from "./fixtures.ts";

// Escape during a drag puts the row back; letting go then opens no menu, and
// the handle still answers the next Enter and the next click.
test("Escape cancels a drag, and letting go opens no menu", async ({ page, account }) => {
  const id = await seedRecipe(account, {
    title: "Escape",
    ingredients: ["uno", "dos", "tres"],
    steps: ["Mezclar."],
  });
  await page.goto(`/es/recipes/${id}/edit`);
  await rowsReady(page);
  const box = await handle(page, 1).boundingBox();
  if (!box) throw new Error("no handle");
  const x = box.x + box.width / 2;
  const y = box.y + box.height / 2;

  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x, y + 80, { steps: 6 });
  await expect(page.getByText("Suelta aquí para quitarlo")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByText("Suelta aquí para quitarlo")).toHaveCount(0);
  await page.mouse.up();
  await expect(page.getByRole("menu")).toHaveCount(0);

  await handle(page, 1).focus();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("menu")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("menu")).toHaveCount(0);
  await handle(page, 1).click();
  await expect(page.getByRole("menu")).toBeVisible();

  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: "Guardar receta" }).click();
  await expect(page.getByRole("heading", { name: "Escape" })).toBeVisible();
  expect(await ingredientsOn(page)).toEqual(["uno", "dos", "tres"]);
});
