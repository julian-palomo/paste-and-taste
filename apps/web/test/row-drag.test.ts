import { describe, expect, it } from "vitest";
import { createRowDrag, type DragEnd } from "../src/recipes/row-drag.ts";
import {
  type IngredientValues,
  moveRow,
  postedRows,
  type Row,
  removeRow,
} from "../src/recipes/row-order.ts";

const row = (name: string): Row<IngredientValues> => ({
  key: name,
  values: { quantity: "", unit: "", name },
});

// Three rows of 100 px from the top of the page, and the × at the bottom
// centre of an 800 px screen, as the component passes them in. The rows are
// moved as the drag places them, the way the component does it.
function drag(from: number) {
  let rows = [row("huevos"), row("patatas"), row("aceite")];
  let at = from;
  const ends: DragEnd[] = [];
  let over = false;
  const control = createRowDrag({
    from,
    rowRects: () => rows.map((_, i) => ({ top: i * 100, bottom: i * 100 + 100 })),
    removeZone: () => ({ top: 700, bottom: 756, left: 167, right: 223 }),
    viewportHeight: () => 800,
    scrollBy: () => {},
    frame: () => () => {},
    onStart: () => {},
    onPlace: (to) => {
      rows = moveRow(rows, at, to);
      at = to;
    },
    onOver: (yes) => {
      over = yes;
    },
    onEnd: (end) => {
      ends.push(end);
      if (end.kind === "remove") rows = removeRow(rows, at).rows;
    },
  });
  return {
    control,
    ends,
    over: () => over,
    sent: () => postedRows("ingredient", rows).filter(([name]) => name.includes("-name-")),
  };
}

describe("a row dragged by its handle", () => {
  it("let go over the ×, is removed from what is sent", () => {
    const { control, ends, over, sent } = drag(0);

    control.down({ x: 20, y: 50 });
    control.move({ x: 100, y: 300 });
    control.move({ x: 195, y: 728 });
    expect(over()).toBe(true);

    expect(control.up({ x: 195, y: 728 })).toBe("drag");
    expect(ends).toEqual([{ kind: "remove" }]);
    expect(sent().map(([, value]) => value)).toEqual(["patatas", "aceite"]);
  });

  it("let go anywhere else, stays where it was taken and is still sent", () => {
    const { control, ends, over, sent } = drag(0);

    control.down({ x: 20, y: 50 });
    control.move({ x: 20, y: 160 });
    control.move({ x: 20, y: 260 });
    expect(over()).toBe(false);

    expect(control.up({ x: 20, y: 260 })).toBe("drag");
    expect(ends).toEqual([{ kind: "keep", to: 2 }]);
    expect(sent().map(([, value]) => value)).toEqual(["patatas", "aceite", "huevos"]);
  });

  it("is a tap, not a drag, when the pointer moves under 6 px", () => {
    const { control, ends, sent } = drag(1);

    control.down({ x: 20, y: 150 });
    control.move({ x: 23, y: 154 });

    expect(control.up({ x: 23, y: 154 })).toBe("tap");
    expect(ends).toEqual([]);
    expect(sent().map(([, value]) => value)).toEqual(["huevos", "patatas", "aceite"]);
  });

  it("goes back where it was picked up on Escape", () => {
    const { control, ends } = drag(0);

    control.down({ x: 20, y: 50 });
    control.move({ x: 20, y: 260 });
    control.cancel();

    expect(ends).toEqual([{ kind: "cancel", from: 0 }]);
  });
});
