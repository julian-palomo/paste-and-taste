import { expect, hydrated, ingredientField, seedRecipe, test } from "./fixtures.ts";

// The floating bars: the bottom navigation takes a tap on each tab, the form's
// save bar saves, and a tap beside a bar, in the gap under it, reaches the page.
test("the bottom navigation takes a tap on each tab", async ({ page, account }) => {
  const id = await seedRecipe(account, {
    title: "Una receta",
    ingredients: ["sal"],
    steps: ["Salar."],
  });
  await page.goto(`/es/recipes/${id}`);
  const navigation = page.getByRole("navigation", { name: "Navegación principal" });

  await navigation.getByRole("link", { name: "Mis recetas" }).tap();
  await expect(page.getByRole("heading", { name: "Mis recetas" })).toBeVisible();
  await navigation.getByRole("link", { name: "Añadir" }).tap();
  await expect(page.getByRole("heading", { name: "Nueva receta" })).toBeVisible();
});

test("the form's save bar saves", async ({ page, account: _ }) => {
  await page.goto("/es/recipes/new");
  await page.getByRole("textbox", { name: "Título" }).fill("Desde la barra");
  await ingredientField(page, 1).fill("agua");
  await page.getByRole("textbox", { name: "Paso 1" }).fill("Hervir.");
  await page.getByRole("button", { name: "Guardar receta" }).tap();
  await expect(page.getByRole("heading", { name: "Desde la barra" })).toBeVisible();
});

test("a tap beside the bottom navigation, or in the gap under it, reaches the page", async ({
  page,
  account,
}) => {
  for (let i = 1; i <= 12; i += 1) {
    await seedRecipe(account, { title: `Receta ${i}`, ingredients: ["sal"], steps: ["Salar."] });
  }
  await page.goto("/es/recipes");
  await hydrated(page);
  const pill = page.getByRole("navigation", { name: "Navegación principal" });
  const pillBox = await pill.boundingBox();
  const viewport = page.viewportSize();
  if (!pillBox || !viewport) throw new Error("no navigation or no viewport");
  // A point between the pill's bottom edge and the screen's bottom.
  const y = Math.round((pillBox.y + pillBox.height + viewport.height) / 2);
  expect(y).toBeGreaterThan(pillBox.y + pillBox.height);

  // Halfway down the list, a recipe's row lies under that point: the page's
  // own link, since the bar's layer lets the point through. elementFromPoint
  // respects pointer-events as a tap does.
  const x = Math.round(viewport.width / 2);
  await page.evaluate(() => window.scrollTo(0, (document.body.scrollHeight - innerHeight) / 2));
  const text = await page.evaluate(
    (point) => document.elementFromPoint(point.x, point.y)?.closest("a")?.textContent ?? "",
    { x, y },
  );
  // The row's title, without the "›" after it.
  const title = /Receta \d+/.exec(text)?.[0] ?? "";
  expect(title, "a recipe's row under the point").not.toBe("");
  // Beside the pill, at its height: inside the bar's layer, which lets the
  // point through to the page (pointer-events none), outside the pill.
  const beside = await page.evaluate(
    (point) => document.elementFromPoint(point.x, point.y)?.closest("main") != null,
    { x: 4, y: Math.round(pillBox.y + pillBox.height / 2) },
  );
  expect(beside, "the page, not the bar, beside the pill").toBe(true);

  await page.touchscreen.tap(x, y);
  await expect(page.getByRole("heading", { name: title, exact: true })).toBeVisible();
});
