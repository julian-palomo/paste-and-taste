import { expect, hydrated, seedRecipe, test } from "./fixtures.ts";

type Page = import("@playwright/test").Page;

// The cooking mode: one step per screen, the address the whole state. A
// recipe for 4 with three steps, cooked for 6.
const tortilla = {
  title: "Tortilla",
  servings: 4,
  ingredients: [
    { quantity: "2", name: "huevos" },
    { quantity: "500", name: "patatas" },
  ],
  steps: ["Pelar las patatas.", "Batir los huevos.", "Cuajar la tortilla."],
};
const heading = (page: Page, name: string) => page.getByRole("heading", { level: 1, name });
const link = (page: Page, name: string) => page.getByRole("link", { name, exact: true });

// What a signed-in app screen has and a cooking screen doesn't.
async function noChrome(page: Page) {
  await expect(page.getByRole("link", { name: "Tu cuenta" })).toHaveCount(0);
  await expect(page.getByRole("navigation")).toHaveCount(0);
}

test.describe("with JavaScript", () => {
  test("from a recipe at 6 servings to the end and back, every screen in place", async ({
    page,
    account,
  }) => {
    const id = await seedRecipe(account, tortilla);
    const cook = `/es/recipes/${id}/cook`;
    await page.goto(`/es/recipes/${id}?servings=6`);
    await hydrated(page);
    await link(page, "Cocinar paso a paso").tap();
    await expect(heading(page, "Antes de empezar")).toBeVisible();
    await expect(page).toHaveURL(`${cook}?servings=6`);
    await hydrated(page);
    await noChrome(page);
    // A mark that a page load would wipe, and every server call made.
    await page.evaluate(() => {
      (window as unknown as { kept: boolean }).kept = true;
    });
    const calls: string[] = [];
    page.on("request", (request) => {
      if (request.url().includes("/_serverFn")) calls.push(request.url());
    });

    const eggs = page.getByRole("checkbox", { name: "3 huevos" });
    await eggs.tap();
    await expect(eggs).toBeChecked();

    // "Empezar" is gone from step 1: the focus moves to the step's heading.
    await link(page, "Empezar").focus();
    await page.keyboard.press("Enter");
    await expect(heading(page, "Pelar las patatas.")).toBeFocused();
    await expect(page).toHaveURL(`${cook}?step=1&servings=6`);
    await noChrome(page);

    // "Siguiente" is still there on step 2: the focus stays on it.
    await link(page, "Siguiente").focus();
    await page.keyboard.press("Enter");
    await expect(heading(page, "Batir los huevos.")).toBeVisible();
    await expect(link(page, "Siguiente")).toBeFocused();
    await expect(page).toHaveURL(`${cook}?step=2&servings=6`);

    await link(page, "Siguiente").tap();
    await expect(heading(page, "Cuajar la tortilla.")).toBeVisible();
    await expect(link(page, "Terminar")).toBeVisible();
    await expect(page).toHaveURL(`${cook}?step=3&servings=6`);
    expect(await page.evaluate(() => (window as unknown as { kept?: boolean }).kept)).toBe(true);
    expect(calls, "no request to the server for a change of screen").toEqual([]);

    await page.reload();
    await expect(heading(page, "Cuajar la tortilla.")).toBeVisible();
    await hydrated(page);

    // The sheet: the quantities for 6, and "Cerrar" leaves the step in place.
    await link(page, "Ingredientes").tap();
    const sheet = page.getByRole("dialog", { name: "Ingredientes" });
    await expect(sheet).toBeVisible();
    await expect(sheet.getByRole("listitem")).toHaveText(["3 huevos", "750 patatas"]);
    await sheet.getByRole("button", { name: "Cerrar" }).tap();
    await expect(sheet).toBeHidden();
    await expect(heading(page, "Cuajar la tortilla.")).toBeVisible();
    await expect(page).toHaveURL(`${cook}?step=3&servings=6`);

    await link(page, "Anterior").tap();
    await expect(heading(page, "Batir los huevos.")).toBeVisible();
    await expect(page).toHaveURL(`${cook}?step=2&servings=6`);
    await link(page, "Siguiente").tap();
    await expect(heading(page, "Cuajar la tortilla.")).toBeVisible();

    // "Terminar" is gone from the end: the focus moves to its heading.
    await link(page, "Terminar").focus();
    await page.keyboard.press("Enter");
    await expect(heading(page, "¡A probar!")).toBeFocused();
    await expect(page).toHaveURL(`${cook}?step=end&servings=6`);
    await expect(link(page, "Salir")).toHaveCount(0);

    await link(page, "Volver a la receta").tap();
    await expect(page).toHaveURL(`/es/recipes/${id}?servings=6`);
    await expect(heading(page, "Tortilla")).toBeVisible();
    await expect(page.locator('[aria-live="polite"]').first()).toHaveText("6");
  });

  test("back from a step leaves the cooking mode in one go", async ({ page, account }) => {
    const id = await seedRecipe(account, tortilla);
    await page.goto(`/es/recipes/${id}`);
    await hydrated(page);
    await link(page, "Cocinar paso a paso").tap();
    await expect(heading(page, "Antes de empezar")).toBeVisible();
    await hydrated(page);
    await link(page, "Empezar").tap();
    await expect(heading(page, "Pelar las patatas.")).toBeVisible();
    await link(page, "Siguiente").tap();
    await expect(heading(page, "Batir los huevos.")).toBeVisible();
    await page.goBack();
    await expect(page).toHaveURL(`/es/recipes/${id}`);
    await expect(heading(page, "Tortilla")).toBeVisible();
  });
});

test.describe("with no JavaScript", () => {
  test.use({ javaScriptEnabled: false });

  test("the same path through the links, the ingredients a page of their own", async ({
    page,
    account,
  }) => {
    const id = await seedRecipe(account, tortilla);
    const cook = `/es/recipes/${id}/cook`;
    await page.goto(`/es/recipes/${id}?servings=6`);
    await link(page, "Cocinar paso a paso").click();
    await expect(page).toHaveURL(`${cook}?servings=6`);
    await noChrome(page);
    const eggs = page.getByRole("checkbox", { name: "3 huevos" });
    await eggs.check();
    await expect(eggs).toBeChecked();

    await link(page, "Empezar").click();
    await expect(page).toHaveURL(`${cook}?step=1&servings=6`);
    await link(page, "Siguiente").click();
    await link(page, "Siguiente").click();
    await expect(page).toHaveURL(`${cook}?step=3&servings=6`);
    await expect(heading(page, "Cuajar la tortilla.")).toBeVisible();

    await link(page, "Ingredientes").click();
    await expect(page).toHaveURL(`${cook}/ingredients?step=3&servings=6`);
    await expect(heading(page, "Ingredientes")).toBeVisible();
    await expect(page.getByRole("main").getByRole("listitem")).toHaveText([
      "3 huevos",
      "750 patatas",
    ]);
    await link(page, "Cerrar").click();
    await expect(page).toHaveURL(`${cook}?step=3&servings=6`);

    await link(page, "Anterior").click();
    await expect(heading(page, "Batir los huevos.")).toBeVisible();
    await link(page, "Siguiente").click();
    await link(page, "Terminar").click();
    await expect(page).toHaveURL(`${cook}?step=end&servings=6`);
    await expect(heading(page, "¡A probar!")).toBeVisible();
    await link(page, "Volver a la receta").click();
    await expect(page).toHaveURL(`/es/recipes/${id}?servings=6`);
  });
});

// Dark whatever the device's mode, from the same tokens' dark values.
test("a cooking screen is dark with the device in light, and the recipe stays light", async ({
  page,
  account,
}) => {
  await page.emulateMedia({ colorScheme: "light" });
  const id = await seedRecipe(account, tortilla);
  const colours = () =>
    page.evaluate(() => {
      const body = getComputedStyle(document.body);
      return {
        background: body.backgroundColor,
        text: body.color,
        scheme: getComputedStyle(document.documentElement).colorScheme,
      };
    });
  await page.goto(`/es/recipes/${id}/cook?step=1`);
  await hydrated(page);
  expect(await colours()).toEqual({
    background: "rgb(19, 23, 17)",
    text: "rgb(233, 239, 227)",
    scheme: "dark",
  });
  await page.goto(`/es/recipes/${id}`);
  expect(await colours()).toEqual({
    background: "rgb(245, 248, 236)",
    text: "rgb(31, 42, 23)",
    scheme: "light",
  });
});

// A step of 400 characters: wider than the room between the first row and
// the actions on a small phone.
const long = `${"Calienta el aceite en la sartén, echa la mezcla y espera. ".repeat(7)}`.slice(
  0,
  400,
);

for (const viewport of [
  { width: 390, height: 844 },
  { width: 320, height: 568 },
]) {
  test.describe(`at ${viewport.width}×${viewport.height}`, () => {
    test.use({ viewport });

    test("no screen scrolls sideways, and a long step stays clear of its actions", async ({
      page,
      account,
    }) => {
      const id = await seedRecipe(account, {
        ...tortilla,
        steps: ["Corto.", long, `Fin. ${long}`],
      });
      const cook = `/es/recipes/${id}/cook`;
      for (const address of [
        cook,
        `${cook}?step=1`,
        `${cook}?step=2`,
        `${cook}?step=end`,
        `${cook}/ingredients?step=2`,
      ]) {
        await page.goto(address);
        const sideways = await page.evaluate(
          () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
        );
        expect(sideways, `${address} scrolls sideways`).toBe(0);
      }

      await page.goto(`${cook}?step=2`);
      await hydrated(page);
      const next = link(page, "Siguiente");
      await expect(next).toBeInViewport({ ratio: 1 });
      // Scrolled to the end, the point just above the step's last line is
      // the step's own, not an action's.
      await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
      await expect(next).toBeInViewport({ ratio: 1 });
      const lastLine = await page.evaluate(() => {
        const step = document.querySelector("h1");
        if (!step) return false;
        const box = step.getBoundingClientRect();
        const found = document.elementFromPoint(box.left + 4, box.bottom - 4);
        return found !== null && step.contains(found);
      });
      expect(lastLine, "the step's last line is readable above the actions").toBe(true);

      // The next step, as long, shows from its top: the page could keep the
      // scroll, so a 0 here is the reset, not the page being too short.
      await next.tap();
      await expect(page).toHaveURL(/step=3/);
      expect(await page.evaluate(() => window.scrollY)).toBe(0);
      await expect(page.getByText("Paso 3 de 3")).toBeInViewport();
    });
  });
}
