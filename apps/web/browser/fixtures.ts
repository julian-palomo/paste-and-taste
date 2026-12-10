import { createApiClient } from "@paste-and-taste/api-client";
import { test as base, expect } from "@playwright/test";

// What every browser test shares (playwright.config.ts). The API's harness,
// `pnpm -C apps/api browser-api`, serves the API at API and its control
// routes at CONTROL: an invitation, a code, a session.
const API = "http://localhost:8787";
const CONTROL = "http://127.0.0.1:8790";
const WEB = "http://localhost:4173";

type Account = { email: string; cookie: string };

// An address of the test's own, so no test reads another's recipes and they
// run in any order: the test's id and its repeat.
export const addressFor = (testId: string, repeat: number) =>
  `cook-${testId}-${repeat}@example.com`;

export const test = base.extend<{ account: Account; onlyLocalhost: undefined }>({
  // Every test fails if its page asks any host but this machine: the run
  // needs no network beyond localhost.
  onlyLocalhost: [
    async ({ page }, use) => {
      const outside: string[] = [];
      page.on("request", (request) => {
        const { protocol, hostname } = new URL(request.url());
        const local = ["localhost", "127.0.0.1", "[::1]"].includes(hostname);
        if ((protocol === "http:" || protocol === "https:") && !local) outside.push(request.url());
      });
      await use(undefined);
      expect(outside, "requests to a host other than localhost").toEqual([]);
    },
    { auto: true },
  ],
  // A new invited address, already signed in, its session in the browser.
  account: async ({ context }, use, testInfo) => {
    const email = addressFor(testInfo.testId, testInfo.repeatEachIndex);
    const answer = await fetch(`${CONTROL}/sign-in`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ email }),
    });
    expect(answer.status, "the harness's sign-in").toBe(200);
    const { cookies } = (await answer.json()) as { cookies: string[] };
    const pairs = cookies.map((cookie) => cookie.slice(0, cookie.indexOf(";")));
    await context.addCookies(
      pairs.map((pair) => ({
        name: pair.slice(0, pair.indexOf("=")),
        value: pair.slice(pair.indexOf("=") + 1),
        url: WEB,
      })),
    );
    await use({ email, cookie: pairs.join("; ") });
  },
});

export { expect };

// The last code the harness's recording sender got for an address.
export async function codeFor(email: string): Promise<string> {
  const answer = await fetch(`${CONTROL}/code?email=${encodeURIComponent(email)}`);
  expect(answer.status, "a code for the address").toBe(200);
  return ((await answer.json()) as { code: string }).code;
}

// A recipe made through the API's own POST /recipes, with the account's
// session, so a test starts from it instead of typing it. An ingredient is a
// name, or a name with its quantity.
export async function seedRecipe(
  account: Account,
  recipe: {
    title: string;
    servings?: number;
    time?: number;
    ingredients: (string | { quantity: string; name: string })[];
    steps: string[];
  },
): Promise<string> {
  const client = createApiClient({ baseUrl: API });
  const created = await client.post("/recipes", {
    body: {
      title: recipe.title,
      language: "es",
      servings: recipe.servings ?? null,
      time: recipe.time ?? null,
      source: null,
      icon: null,
      ingredients: recipe.ingredients.map((ingredient) =>
        typeof ingredient === "string"
          ? { name: ingredient, quantity: null, unit: null }
          : { ...ingredient, unit: null },
      ),
      steps: recipe.steps,
    },
    headers: { cookie: account.cookie },
  });
  return created.id;
}

// The ingredients a recipe's page shows, in their order.
export async function ingredientsOn(page: import("@playwright/test").Page): Promise<string[]> {
  const items = page.getByRole("main").getByRole("list").first().getByRole("listitem");
  return (await items.allInnerTexts()).map((text) => text.trim());
}

// An ingredient's name field in the form, by its row: "Ingrediente 2".
export const ingredientField = (page: import("@playwright/test").Page, row: number) =>
  page.getByRole("textbox", { name: `Ingrediente Ingrediente ${row}`, exact: true });

// A row's handle, by its number: "Mover el ingrediente 2".
export const handle = (page: import("@playwright/test").Page, row: number) =>
  page.getByRole("button", { name: `Mover el ingrediente ${row}`, exact: true });

// Once React has taken the page over: its nodes then carry React's own key
// (an internal of React, read only here). Scrolling before that loses to the
// router's scroll restoration as it hydrates, and a test would pass by luck.
export const hydrated = (page: import("@playwright/test").Page) =>
  page.waitForFunction(() => {
    const main = document.querySelector("main");
    return main !== null && Object.keys(main).some((key) => key.startsWith("__reactFiber$"));
  });

// Once the recipe form has switched to its rows: the "Nº" fields leave the
// page (recipes/form-rows.tsx). Before it, the handles and "+ Añadir" are in
// the page but answer nothing.
export const rowsReady = (page: import("@playwright/test").Page) =>
  expect(page.locator('[name="ingredient-order-0"]')).toHaveCount(0);
