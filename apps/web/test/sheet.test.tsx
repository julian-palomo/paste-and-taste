import { renderToString } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { Sheet } from "../src/pieces/sheet.tsx";

// The sheet that confirms a destructive action (DESIGN.md, the screen rules):
// a link to the question's own page, which a click opens over the page instead
// once JavaScript runs.
describe("Sheet", () => {
  const render = (kind: "danger" | "danger-text") =>
    renderToString(
      <Sheet
        trigger={{ href: "/es/recipes/1/delete", text: "Borrar receta", kind }}
        label="¿Borrar?"
      >
        <p>Inside</p>
      </Sheet>,
    );

  it.each(["danger", "danger-text"] as const)(
    "is opened by a link to the question's page, drawn as a %s button",
    (kind) => {
      const html = render(kind);
      const link =
        /<a href="\/es\/recipes\/1\/delete"[^>]*>Borrar receta<\/a>/.exec(html)?.[0] ?? "";

      expect(link).not.toBe("");
      expect(link).toContain(kind === "danger" ? "bg-danger-button" : "text-danger");
    },
  );

  it("holds its content in a dialog named by its label, which rises from the bottom", () => {
    const html = render("danger");

    expect(html).toMatch(
      /<dialog[^>]*aria-label="¿Borrar\?"[^>]*class="[^"]*animate-rise[^"]*"[^>]*><p>Inside<\/p><\/dialog>/,
    );
  });
});
