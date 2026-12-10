import { expect, ingredientField, ingredientsOn, rowsReady, test } from "./fixtures.ts";

// A recipe by hand, its whole life: added with ingredients and steps, seen in
// the list and on its page, edited, and deleted after the question.
test("adds, shows, edits and deletes a recipe", async ({ page, account: _ }) => {
  await page.goto("/es/recipes/new");
  await rowsReady(page);
  await page.getByRole("textbox", { name: "Título" }).fill("Tortilla de prueba");
  await ingredientField(page, 1).fill("huevos");
  await page.getByRole("button", { name: "+ Añadir ingrediente" }).click();
  await ingredientField(page, 2).fill("patatas");
  await page.getByRole("textbox", { name: "Paso 1", exact: true }).fill("Pelar las patatas.");
  await page.getByRole("button", { name: "+ Añadir paso" }).click();
  await page.getByRole("textbox", { name: "Paso 2", exact: true }).fill("Cuajar la tortilla.");
  await page.getByRole("button", { name: "Guardar receta" }).click();

  await expect(page.getByRole("heading", { name: "Tortilla de prueba" })).toBeVisible();
  expect(await ingredientsOn(page)).toEqual(["huevos", "patatas"]);

  await page.getByRole("link", { name: "Mis recetas" }).first().click();
  await page.getByRole("link", { name: /Tortilla de prueba/ }).click();
  await page.getByRole("link", { name: "Editar" }).click();
  await expect(page.getByRole("heading", { name: "Editar la receta" })).toBeVisible();
  await page.getByRole("textbox", { name: "Título" }).fill("Tortilla editada");
  await page.getByRole("button", { name: "Guardar receta" }).click();
  await expect(page.getByRole("heading", { name: "Tortilla editada" })).toBeVisible();

  // The edit changed the recipe, not saved a second one: the list holds it
  // once, under its new title, and the old title is gone.
  await page.goto("/es/recipes");
  await expect(page.getByRole("link", { name: /Tortilla/ })).toHaveCount(1);
  await expect(page.getByRole("link", { name: /Tortilla de prueba/ })).toHaveCount(0);
  await page.getByRole("link", { name: /Tortilla editada/ }).click();

  await page.getByRole("link", { name: "Borrar receta" }).click();
  const question = page.getByRole("dialog");
  await expect(question.getByRole("heading", { name: "¿Borrar esta receta?" })).toBeVisible();
  await question.getByRole("button", { name: "Borrar receta" }).click();
  await expect(page.getByRole("heading", { name: "Mis recetas" })).toBeVisible();
  await expect(page.getByRole("link", { name: /Tortilla editada/ })).toHaveCount(0);
});
