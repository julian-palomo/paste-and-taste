import { Validator } from "@cfworker/json-schema";
import { describe, expect, it } from "vitest";
import { createApp, noDatabase } from "../src/app.ts";
import { openApiDocument } from "../src/openapi.ts";
import { ICONS } from "../src/recipes/recipe-icon.ts";

// What the document says about a field, which typecheck and the contract test
// can't see: a client's types are generated from it, so a schema that refuses
// what the API takes, or takes what it refuses, gives a client the wrong type.
const document = openApiDocument(createApp({ APP_ENV: "development" }, noDatabase)) as {
  components: { schemas: Record<string, object> };
};

function accepts(name: string, body: unknown): boolean {
  const schema = document.components.schemas[name];
  if (!schema) throw new Error(`The document has no schema ${name}.`);
  return new Validator({ ...schema, components: document.components }, "2020-12").validate(body)
    .valid;
}

const input = {
  title: "Gazpacho",
  language: "es",
  servings: null,
  time: null,
  ingredients: [{ name: "tomate", quantity: null, unit: null }],
  steps: ["Triturar."],
  source: null,
  icon: null,
};

describe("the recipe's icon in the document", () => {
  it("takes null or a name from the list in the body, and nothing else", () => {
    expect(accepts("RecipeInput", input)).toBe(true);
    for (const icon of ICONS) expect(accepts("RecipeInput", { ...input, icon }), icon).toBe(true);
    expect(accepts("RecipeInput", { ...input, icon: "pizza" })).toBe(false);
  });

  it("is a name from the list in every answer, never null", () => {
    expect(accepts("Icon", "tomato")).toBe(true);
    expect(accepts("Icon", null)).toBe(false);
    expect(document.components.schemas.Recipe).toMatchObject({
      properties: { icon: { $ref: "#/components/schemas/Icon" } },
    });
    expect(document.components.schemas.RecipeSummary).toMatchObject({
      properties: { icon: { $ref: "#/components/schemas/Icon" } },
    });
  });
});
