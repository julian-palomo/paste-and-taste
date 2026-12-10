import { expect, ingredientsOn, test } from "./fixtures.ts";

// With no JavaScript the form is the server's: spare rows, and "Nº" sets the
// order. Adding and editing still work.
test.use({ javaScriptEnabled: false });

test("adds and edits a recipe with no JavaScript, in the order Nº gives", async ({
  page,
  account: _,
}) => {
  await page.goto("/es/recipes/new");
  await page.getByRole("textbox", { name: "Título" }).fill("Sin JavaScript");
  await page.getByRole("textbox", { name: "Nº Ingrediente 1", exact: true }).fill("2");
  await page
    .getByRole("textbox", { name: "Ingrediente Ingrediente 1", exact: true })
    .fill("primero");
  await page.getByRole("textbox", { name: "Nº Ingrediente 2", exact: true }).fill("1");
  await page
    .getByRole("textbox", { name: "Ingrediente Ingrediente 2", exact: true })
    .fill("segundo");
  await page.getByRole("textbox", { name: "Paso 1", exact: true }).fill("Mezclar.");
  await page.getByRole("button", { name: "Guardar receta" }).click();

  await expect(page.getByRole("heading", { name: "Sin JavaScript" })).toBeVisible();
  expect(await ingredientsOn(page)).toEqual(["segundo", "primero"]);

  await page.getByRole("link", { name: "Editar" }).click();
  await page.getByRole("textbox", { name: "Título" }).fill("Sin JavaScript, editada");
  await page.getByRole("button", { name: "Guardar receta" }).click();
  await expect(page.getByRole("heading", { name: "Sin JavaScript, editada" })).toBeVisible();

  // The edit changed the recipe, not saved a second one: the list holds one.
  await page.goto("/es/recipes");
  await expect(page.getByRole("link", { name: /Sin JavaScript/ })).toHaveCount(1);
  await expect(page.getByRole("link", { name: /Sin JavaScript, editada/ })).toHaveCount(1);
});
