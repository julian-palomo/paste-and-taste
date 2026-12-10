import { expect, hydrated, ingredientsOn, seedRecipe, test } from "./fixtures.ts";

type Page = import("@playwright/test").Page;

// A recipe for 4 shown for another number (issue #162): the number lives in
// the address, the quantities follow, and nothing is saved.
const forFour = {
  title: "Para cuatro",
  servings: 4,
  ingredients: [
    { quantity: "2", name: "huevos" },
    { quantity: "un puñado", name: "perejil" },
  ],
  steps: ["Batir."],
};
const number = (page: Page) => page.locator('[aria-live="polite"]');
const more = (page: Page) => page.getByRole("link", { name: "Una ración más" });
const fewer = (page: Page) => page.getByRole("link", { name: "Una ración menos" });

test.describe("with JavaScript", () => {
  test("+ twice changes the number and the quantities in place, and the way back restores them", async ({
    page,
    account,
  }) => {
    const id = await seedRecipe(account, forFour);
    await page.goto(`/es/recipes/${id}`);
    await hydrated(page);
    // A mark that a page load would wipe, and every server call made.
    await page.evaluate(() => {
      (window as unknown as { kept: boolean }).kept = true;
    });
    const calls: string[] = [];
    page.on("request", (request) => {
      if (request.url().includes("/_serverFn")) calls.push(request.url());
    });

    await more(page).tap();
    await expect(number(page)).toHaveText("5");
    await more(page).tap();
    await expect(number(page)).toHaveText("6");
    expect(await ingredientsOn(page)).toEqual(["3 huevos", "un puñado perejil"]);
    await expect(page.getByText("Las cantidades sin número no cambian.")).toBeVisible();
    await expect(page).toHaveURL(/\?servings=6$/);
    expect(await page.evaluate(() => (window as unknown as { kept?: boolean }).kept)).toBe(true);
    expect(calls, "no request to the server for a tap").toEqual([]);

    await page.reload();
    await expect(number(page)).toHaveText("6");
    expect(await ingredientsOn(page)).toEqual(["3 huevos", "un puñado perejil"]);

    await hydrated(page);
    await page.getByRole("link", { name: "Volver a 4 raciones" }).tap();
    await expect(number(page)).toHaveText("4");
    expect(await ingredientsOn(page)).toEqual(["2 huevos", "un puñado perejil"]);
    await expect(page).toHaveURL(new RegExp(`/es/recipes/${id}$`));
    await expect(page.getByText("Las cantidades sin número no cambian.")).toHaveCount(0);
  });

  test("back leaves the recipe instead of undoing the taps", async ({ page, account }) => {
    const id = await seedRecipe(account, forFour);
    await page.goto("/es/recipes");
    await page.getByRole("link", { name: /Para cuatro/ }).click();
    await expect(page).toHaveURL(new RegExp(`/es/recipes/${id}$`));
    await hydrated(page);
    await more(page).tap();
    await expect(number(page)).toHaveText("5");
    await more(page).tap();
    await expect(number(page)).toHaveText("6");
    await page.goBack();
    await expect(page.getByRole("heading", { name: "Mis recetas" })).toBeVisible();
  });

  test("at 1, − does nothing", async ({ page, account }) => {
    const id = await seedRecipe(account, forFour);
    await page.goto(`/es/recipes/${id}?servings=1`);
    await hydrated(page);
    await expect(fewer(page)).toHaveAttribute("aria-disabled", "true");
    expect(await fewer(page).getAttribute("href")).toBeNull();
    // Playwright won't tap what is aria-disabled on its own: forced, the tap
    // still changes nothing.
    await fewer(page).tap({ force: true });
    await expect(number(page)).toHaveText("1");
    await expect(page).toHaveURL(/\?servings=1$/);
  });
});

test.describe("with no JavaScript", () => {
  test.use({ javaScriptEnabled: false });

  test("the links change the number and the quantities, and the way back restores them", async ({
    page,
    account,
  }) => {
    const id = await seedRecipe(account, forFour);
    await page.goto(`/es/recipes/${id}`);
    await more(page).click();
    await expect(page).toHaveURL(/\?servings=5$/);
    await more(page).click();
    await expect(page).toHaveURL(/\?servings=6$/);
    await expect(number(page)).toHaveText("6");
    expect(await ingredientsOn(page)).toEqual(["3 huevos", "un puñado perejil"]);
    await expect(page.getByText("Las cantidades sin número no cambian.")).toBeVisible();

    await page.getByRole("link", { name: "Volver a 4 raciones" }).click();
    await expect(page).toHaveURL(new RegExp(`/es/recipes/${id}$`));
    await expect(number(page)).toHaveText("4");
    expect(await ingredientsOn(page)).toEqual(["2 huevos", "un puñado perejil"]);
  });

  test("at 1, − is no link", async ({ page, account }) => {
    const id = await seedRecipe(account, forFour);
    await page.goto(`/es/recipes/${id}?servings=1`);
    await expect(fewer(page)).toHaveAttribute("aria-disabled", "true");
    expect(await fewer(page).getAttribute("href")).toBeNull();
  });
});
