import { describe, expect, it } from "vitest";
import { working } from "../src/sign-in/working.tsx";

// The working state of an action that waits on the server: its words, and
// which button carries them, from the moment it starts until the next page.
describe("working", () => {
  it("starts with the action's words, on the button that carries them", () => {
    expect(working(null, { type: "started", label: "Entrando…", on: "main" })).toEqual({
      label: "Entrando…",
      on: "main",
    });
  });

  it("keeps the first action: nothing else on the step can be pressed meanwhile", () => {
    const first = { label: "Entrando…", on: "main" };

    expect(working(first, { type: "started", label: "Enviando…", on: "/send" })).toBe(first);
  });

  // A failed action, and a page brought back by the back button, are ready
  // again: nobody is left on "Entrando…".
  it.each(["failed", "restored"] as const)("ends on %s", (type) => {
    expect(working({ label: "Entrando…", on: "main" }, { type })).toBeNull();
  });
});
