import { describe, expect, it } from "vitest";
import { openSheet } from "../src/account/delete-sheet-flow.ts";

// A click as the browser reports it, and a dialog with or without showModal.
function click(keys: Partial<{ button: number; metaKey: boolean; ctrlKey: boolean }> = {}) {
  let prevented = false;
  return {
    event: {
      button: 0,
      metaKey: false,
      ctrlKey: false,
      shiftKey: false,
      altKey: false,
      ...keys,
      preventDefault: () => {
        prevented = true;
      },
    },
    prevented: () => prevented,
  };
}

function dialog() {
  let opened = 0;
  return {
    element: {
      showModal: () => {
        opened += 1;
      },
    },
    opened: () => opened,
  };
}

describe("openSheet", () => {
  it("opens the sheet instead of following the link", () => {
    const { event, prevented } = click();
    const sheet = dialog();

    openSheet(event, sheet.element);

    expect(prevented()).toBe(true);
    expect(sheet.opened()).toBe(1);
  });

  // A browser with no <dialog>, or a click before the page is ready: the link
  // opens the question's own page.
  it.each([
    ["no dialog", null],
    ["a dialog without showModal", {}],
  ])("with %s, lets the link open the page", (_, element) => {
    const { event, prevented } = click();

    openSheet(event, element);

    expect(prevented()).toBe(false);
  });

  // Opening the page in a new tab, or any button but the main one, stays the
  // browser's.
  it.each([
    ["a middle click", { button: 1 }],
    ["cmd-click", { metaKey: true }],
    ["ctrl-click", { ctrlKey: true }],
  ])("leaves %s to the browser", (_, keys) => {
    const { event, prevented } = click(keys);
    const sheet = dialog();

    openSheet(event, sheet.element);

    expect(prevented()).toBe(false);
    expect(sheet.opened()).toBe(0);
  });
});
