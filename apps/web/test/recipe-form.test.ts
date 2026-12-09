import { describe, expect, it } from "vitest";
import {
  checkRecipe,
  clearDraftCookies,
  draftCookies,
  parseRecipeError,
  type RecipeFormValues,
  readDraft,
  readRecipeForm,
  recipeErrorSearch,
  toRecipeInput,
} from "../src/recipes/recipe-form.ts";

// A form as the browser posts it: fields by name, rows by index.
function form(fields: Record<string, string>): FormData {
  const data = new FormData();
  for (const [name, value] of Object.entries(fields)) data.set(name, value);
  return data;
}

const filled = {
  title: "Tortilla de patatas",
  servings: "4",
  time: "40 min",
  source: "https://example.com/tortilla",
  "ingredient-order-0": "2",
  "ingredient-quantity-0": "4",
  "ingredient-unit-0": "",
  "ingredient-name-0": "huevos",
  "ingredient-order-1": "1",
  "ingredient-quantity-1": "500",
  "ingredient-unit-1": "g",
  "ingredient-name-1": "patatas",
  "ingredient-order-2": "3",
  "ingredient-quantity-2": "",
  "ingredient-unit-2": "",
  "ingredient-name-2": "",
  "step-order-0": "1",
  "step-text-0": "Pela y corta las patatas.",
  "step-order-1": "2",
  "step-text-1": "",
  "step-order-2": "3",
  "step-text-2": "Cuaja la tortilla.",
};

describe("the icon", () => {
  it("is sent when one is picked, and Automático sends none", () => {
    const input = (icon: string | undefined) =>
      toRecipeInput(
        readRecipeForm(form({ ...filled, ...(icon === undefined ? {} : { icon }) })),
        "es",
      );

    expect(input("lemon")).toMatchObject({ icon: "lemon" });
    expect(input("")).toMatchObject({ icon: null });
    expect(input(undefined)).toMatchObject({ icon: null });
  });

  // Anyone can post the form: a name the API doesn't know is Automático.
  it("drops a name the API doesn't know", () => {
    expect(readRecipeForm(form({ ...filled, icon: "pizza" })).icon).toBe("");
  });

  it("is kept in the draft, and a draft from before it reads as Automático", () => {
    const values = readRecipeForm(form({ ...filled, icon: "cheese" }));
    const cookies = (draftCookies(values, { secure: false }, "new") ?? []).map(
      (cookie) => cookie.split(";")[0],
    );

    expect(readDraft(cookies.join("; "), "new")?.icon).toBe("cheese");

    const { icon: _, ...before } = values;
    const old = `recipe_draft_0=${encodeURIComponent(JSON.stringify({ form: "new", values: before }))}`;
    expect(readDraft(old, "new")?.icon).toBe("");
  });
});

describe("readRecipeForm and toRecipeInput", () => {
  it("sends time and servings as numbers: blank is null, and text that isn't a number NaN", () => {
    const input = (servings: string, time: string) =>
      toRecipeInput(readRecipeForm(form({ ...filled, servings, time })), "es");

    expect(input(" ", "")).toMatchObject({ servings: null, time: null });
    expect(input(" 4 ", "45")).toMatchObject({ servings: 4, time: 45 });
    expect(input("unos 4", "40 min")).toMatchObject({ servings: Number.NaN, time: Number.NaN });
  });

  it("leaves out empty rows, orders rows by their number, and turns empty fields into null", () => {
    const values = readRecipeForm(form({ ...filled, servings: "", time: " " }));

    expect(toRecipeInput(values, "es")).toEqual({
      title: "Tortilla de patatas",
      language: "es",
      servings: null,
      time: null,
      source: "https://example.com/tortilla",
      ingredients: [
        { quantity: "500", unit: "g", name: "patatas" },
        { quantity: "4", unit: null, name: "huevos" },
      ],
      steps: ["Pela y corta las patatas.", "Cuaja la tortilla."],
      icon: null,
    });
  });

  it("keeps the rows' own order when their numbers aren't numbers or repeat", () => {
    const values = readRecipeForm(
      form({
        ...filled,
        "ingredient-order-0": "x",
        "ingredient-order-1": "x",
        "step-order-0": "1",
        "step-order-2": "1",
      }),
    );
    const input = toRecipeInput(values, "en");

    expect(input.ingredients.map((i) => i.name)).toEqual(["huevos", "patatas"]);
    expect(input.steps).toEqual(["Pela y corta las patatas.", "Cuaja la tortilla."]);
    expect(input.language).toBe("en");
  });

  it("reads back the rows it was given, with what was typed in each", () => {
    const values = readRecipeForm(form(filled));

    expect(values.ingredients).toHaveLength(3);
    expect(values.ingredients[1]).toEqual({
      order: "1",
      quantity: "500",
      unit: "g",
      name: "patatas",
    });
    expect(values.steps[1]).toEqual({ order: "2", text: "" });
  });
});

// The API's own rules for a recipe (apps/api/src/recipes/recipes.routes.ts),
// checked before posting, so the first field with an error is known.
describe("checkRecipe", () => {
  const valid = readRecipeForm(form(filled));
  const with_ = (fields: Record<string, string>) => readRecipeForm(form({ ...filled, ...fields }));

  it("finds nothing wrong in a whole recipe", () => {
    expect(checkRecipe(valid)).toBeUndefined();
  });

  it.each([
    ["no title", { title: "  " }, "title", "title-missing"],
    ["a source on another protocol", { source: "ftp://example.com/x" }, "source", "source-invalid"],
    ["a source with no domain", { source: "https://localhost/x" }, "source", "source-invalid"],
    [
      "a source that is an IP address",
      { source: "https://127.0.0.1/x" },
      "source",
      "source-invalid",
    ],
    ["a source that isn't an address", { source: "tortilla" }, "source", "source-invalid"],
    // Hosts zod's domain rule refuses, which the API applies (z.httpUrl).
    [
      "a source with an underscore in its host",
      { source: "https://my_blog.example.com/x" },
      "source",
      "source-invalid",
    ],
    [
      "a source whose host starts with a hyphen",
      { source: "https://-a.example.com/" },
      "source",
      "source-invalid",
    ],
    [
      "a source with an empty label",
      { source: "https://a..example.com/" },
      "source",
      "source-invalid",
    ],
    [
      "an ingredient with a quantity but no name",
      { "ingredient-quantity-2": "1", "ingredient-name-2": "" },
      "ingredient-name-2",
      "ingredient-name-missing",
    ],
    [
      "no ingredient",
      {
        "ingredient-name-0": "",
        "ingredient-quantity-0": "",
        "ingredient-name-1": "",
        "ingredient-quantity-1": "",
        "ingredient-unit-1": "",
      },
      "ingredient-name-0",
      "ingredients-missing",
    ],
    ["no step", { "step-text-0": "", "step-text-2": "" }, "step-text-0", "steps-missing"],
  ])("with %s, the error is on %s", (_, fields, field, kind) => {
    expect(checkRecipe(with_(fields))).toEqual({ field, kind });
  });

  it("names the first field with an error, in the form's order", () => {
    expect(checkRecipe(with_({ title: "", "step-text-0": "", "step-text-2": "" }))).toEqual({
      field: "title",
      kind: "title-missing",
    });
  });

  it("takes an empty source as none", () => {
    expect(checkRecipe(with_({ source: "" }))).toBeUndefined();
  });
});

describe("the draft cookies", () => {
  const ID = "7c0c1f9e-2d0a-4e5b-9f1a-0b2c3d4e5f60";
  const values: RecipeFormValues = readRecipeForm(form(filled));
  const header = (cookies: string[]) => cookies.map((c) => c.split(";")[0]).join("; ");

  it("are HttpOnly, SameSite=Lax, for the whole site, for 5 minutes, and Secure on HTTPS only", () => {
    for (const secure of [true, false]) {
      const [cookie = ""] = draftCookies(values, { secure }, "new") ?? [];
      const attributes = cookie.split("; ");
      expect(cookie).toMatch(/^recipe_draft_0=/);
      expect(attributes).toEqual(
        expect.arrayContaining(["Path=/", "HttpOnly", "SameSite=Lax", "Max-Age=300"]),
      );
      expect(attributes.includes("Secure")).toBe(secure);
    }
  });

  it("give back what was typed, among other cookies", () => {
    const cookies = draftCookies(values, { secure: false }, "new") ?? [];

    expect(readDraft(`session=abc; ${header(cookies)}; other=1`, "new")).toEqual(values);
  });

  it("split a long recipe over several cookies of under 4000 bytes each", () => {
    const long = {
      ...values,
      steps: Array.from({ length: 12 }, (_, i) => ({
        order: String(i + 1),
        text: "x".repeat(400),
      })),
    };
    const cookies = draftCookies(long, { secure: true }, "new") ?? [];

    expect(cookies.length).toBeGreaterThan(1);
    for (const cookie of cookies)
      expect(new TextEncoder().encode(cookie).length).toBeLessThan(4000);
    expect(readDraft(header(cookies), "new")).toEqual(long);
  });

  // Three chunks keep the Cookie header well under the 16384 bytes of headers
  // Node's HTTP server, which vite dev uses, accepts in all.
  it("keep nothing when the recipe needs more than 3 cookies", () => {
    const huge = {
      ...values,
      steps: Array.from({ length: 30 }, (_, i) => ({
        order: String(i + 1),
        text: "x".repeat(400),
      })),
    };

    expect(draftCookies(huge, { secure: false }, "new")).toBeUndefined();
  });

  // A draft belongs to the form it was typed in, so it never fills another
  // recipe's form, where saving would overwrite that recipe.
  it("give back what was typed only on the form it came from", () => {
    const other = "11111111-2d0a-4e5b-9f1a-0b2c3d4e5f60";
    const fromNew = header(draftCookies(values, { secure: false }, "new") ?? []);
    const fromEdit = header(draftCookies(values, { secure: false }, ID) ?? []);

    expect(readDraft(fromNew, "new")).toEqual(values);
    expect(readDraft(fromNew, ID)).toBeUndefined();
    expect(readDraft(fromEdit, ID)).toEqual(values);
    expect(readDraft(fromEdit, "new")).toBeUndefined();
    expect(readDraft(fromEdit, other)).toBeUndefined();
  });

  it.each([
    ["no cookie header", undefined],
    ["no draft", "session=abc"],
    ["a broken draft", "recipe_draft_0=not-json"],
    ["a draft of another shape", `recipe_draft_0=${encodeURIComponent('{"title":1}')}`],
  ])("read %s as none", (_, cookieHeader) => {
    expect(readDraft(cookieHeader, "new")).toBeUndefined();
  });

  it("are deleted, all three, by expired cookies of the same names and attributes", () => {
    const cleared = clearDraftCookies({ secure: true });

    expect(cleared.map((c) => c.split("=")[0])).toEqual([
      "recipe_draft_0",
      "recipe_draft_1",
      "recipe_draft_2",
    ]);
    for (const cookie of cleared) {
      expect(cookie.split("; ")).toEqual(expect.arrayContaining(["Max-Age=0", "Path=/", "Secure"]));
    }
  });
});

describe("parseRecipeError", () => {
  it.each([
    ["title-missing", "title"],
    ["ingredient-name-missing", "ingredient-name-3"],
    ["steps-missing", "step-text-0"],
  ])("reads %s on %s", (kind, field) => {
    expect(parseRecipeError(kind, field)).toEqual({ kind, field });
  });

  it.each([
    ["other", "title"],
    ["title-missing", "other"],
    ["title-missing", "ingredient-name-"],
    [undefined, "title"],
    ["title-missing", undefined],
  ])("reads %s on %s as none", (kind, field) => {
    expect(parseRecipeError(kind, field)).toBeUndefined();
  });
});

// The router rewrites an address whose validated search differs in shape from
// its query, which would drop ?field=: the form's search stays two strings.
describe("recipeErrorSearch", () => {
  it("keeps ?error= and ?field= as the two strings the address has", () => {
    expect(recipeErrorSearch({ error: "source-invalid", field: "source" })).toEqual({
      error: "source-invalid",
      field: "source",
    });
  });

  it("drops both when either isn't one the form knows", () => {
    expect(recipeErrorSearch({ error: "other", field: "source" })).toEqual({
      error: undefined,
      field: undefined,
    });
  });
});
