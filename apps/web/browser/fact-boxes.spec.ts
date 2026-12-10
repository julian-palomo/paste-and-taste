import { expect, hydrated, seedRecipe, test } from "./fixtures.ts";

type Page = import("@playwright/test").Page;

// The row of fact boxes on a recipe's page (DESIGN.md, section 10, "Boxes side
// by side"), measured: a box is half the row less the gap, alone or not; a
// lone one is centred; the two values stand on one line.
const base = {
  title: "Cajas",
  ingredients: [{ quantity: "2", name: "huevos" }],
  steps: ["Batir."],
};
const box = (page: Page, term: string) =>
  page.getByRole("term").filter({ hasText: term }).locator("..");
const boxOf = async (page: Page, term: string) => {
  const found = await box(page, term).boundingBox();
  if (!found) throw new Error(`no box for ${term}`);
  return found;
};
const open = async (page: Page, id: string) => {
  await page.goto(`/es/recipes/${id}`);
  await hydrated(page);
};

test("two boxes share the row, and their values stand on one line", async ({ page, account }) => {
  await open(page, await seedRecipe(account, { ...base, servings: 4, time: 40 }));
  const servings = await boxOf(page, "Raciones");
  const time = await boxOf(page, "Tiempo");
  expect(Math.abs(servings.width - time.width)).toBeLessThanOrEqual(1);

  const middle = async (text: ReturnType<Page["locator"]>) => {
    const found = await text.boundingBox();
    if (!found) throw new Error("no value");
    return found.y + found.height / 2;
  };
  const number = await middle(page.locator('[aria-live="polite"]'));
  const minutes = await middle(page.getByText("40 min", { exact: true }));
  expect(Math.abs(number - minutes)).toBeLessThanOrEqual(1);
});

test("a lone box keeps that width, centred", async ({ page, account }) => {
  await open(page, await seedRecipe(account, { ...base, servings: 4, time: 40 }));
  const half = (await boxOf(page, "Raciones")).width;
  const viewport = page.viewportSize();
  if (!viewport) throw new Error("no viewport");

  for (const [recipe, term] of [
    [{ ...base, servings: 4 }, "Raciones"],
    [{ ...base, time: 40 }, "Tiempo"],
  ] as const) {
    await open(page, await seedRecipe(account, recipe));
    const lone = await boxOf(page, term);
    expect(Math.abs(lone.width - half)).toBeLessThanOrEqual(1);
    const left = lone.x;
    const right = viewport.width - (lone.x + lone.width);
    expect(Math.abs(left - right)).toBeLessThanOrEqual(1);
  }
});
