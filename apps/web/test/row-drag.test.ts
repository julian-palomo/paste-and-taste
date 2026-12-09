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

// Rows of 100 px from the top of the page, and the × at the bottom centre of
// an 844 px screen, 228 px wide, as the component passes them in. During a
// drag the rows keep the order they were picked up in, so their boxes stay
// where they are; the order is committed when the row is let go, the way the
// component does it.
function drag(from: number, names = ["huevos", "patatas", "aceite"]) {
  let rows = names.map(row);
  const places: number[] = [];
  const ends: DragEnd[] = [];
  const scrolled: number[] = [];
  let frame: (() => void) | null = null;
  let over = false;
  const control = createRowDrag({
    from,
    rowRects: () => names.map((_, i) => ({ top: i * 100, bottom: i * 100 + 100 })),
    removeZone: () => ({ top: 700, bottom: 820, left: 81, right: 309 }),
    viewportHeight: () => 844,
    scrollBy: (dy) => scrolled.push(dy),
    frame: (run) => {
      frame = run;
      return () => {
        frame = null;
      };
    },
    onStart: () => {},
    onPlace: (to) => places.push(to),
    onOver: (yes) => {
      over = yes;
    },
    onEnd: (end) => {
      ends.push(end);
      if (end.kind === "remove") rows = removeRow(rows, from).rows;
      if (end.kind === "keep") rows = moveRow(rows, from, end.to);
    },
  });
  return {
    control,
    places,
    ends,
    scrolled,
    // One frame of the page's own scrolling, as requestAnimationFrame runs it.
    tick: () => frame?.(),
    over: () => over,
    sent: () =>
      postedRows("ingredient", rows)
        .filter(([name]) => name.includes("-name-"))
        .map(([, value]) => value),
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
    expect(sent()).toEqual(["patatas", "aceite"]);
  });

  it("let go anywhere else, stays where it was taken and is still sent", () => {
    const { control, ends, over, sent } = drag(0);

    control.down({ x: 20, y: 50 });
    control.move({ x: 20, y: 160 });
    control.move({ x: 20, y: 260 });
    expect(over()).toBe(false);

    expect(control.up({ x: 20, y: 260 })).toBe("drag");
    expect(ends).toEqual([{ kind: "keep", to: 2 }]);
    expect(sent()).toEqual(["patatas", "aceite", "huevos"]);
  });

  // Its own box is the one left out, not the box at its current place: taken
  // past a neighbour and brought back, it lands where a straight drag would.
  it("taken past a neighbour and brought back, lands where a straight drag would", () => {
    const five = ["huevos", "patatas", "aceite", "sal", "cebolla"];
    const down = drag(0, five);
    down.control.down({ x: 20, y: 50 });
    down.control.move({ x: 20, y: 160 });
    down.control.move({ x: 20, y: 260 });
    down.control.move({ x: 20, y: 200 });
    down.control.up({ x: 20, y: 200 });

    const straight = drag(0, five);
    straight.control.down({ x: 20, y: 50 });
    straight.control.move({ x: 20, y: 200 });
    straight.control.up({ x: 20, y: 200 });

    expect(down.places).toEqual([1, 2, 1]);
    expect(down.sent()).toEqual(straight.sent());
    expect(down.sent()).toEqual(["patatas", "huevos", "aceite", "sal", "cebolla"]);

    const up = drag(3, five);
    up.control.down({ x: 20, y: 350 });
    up.control.move({ x: 20, y: 240 });
    up.control.move({ x: 20, y: 120 });
    up.control.move({ x: 20, y: 200 });
    up.control.up({ x: 20, y: 200 });

    expect(up.places).toEqual([2, 1, 2]);
    expect(up.sent()).toEqual(["huevos", "patatas", "sal", "aceite", "cebolla"]);
  });

  // The page scrolls down near the bottom, beside the × as well as above it,
  // never over the × itself; and up near the top.
  it("scrolls the page near the edges, but not over the ×", () => {
    const beside = drag(0);
    beside.control.down({ x: 40, y: 50 });
    beside.control.move({ x: 40, y: 770 });
    beside.tick();
    expect(beside.scrolled.length).toBeGreaterThan(0);
    expect(beside.scrolled.every((dy) => dy > 0)).toBe(true);

    const above = drag(0);
    above.control.down({ x: 195, y: 50 });
    above.control.move({ x: 195, y: 660 });
    above.tick();
    expect(above.scrolled.length).toBeGreaterThan(0);

    const onTheX = drag(0);
    onTheX.control.down({ x: 195, y: 50 });
    onTheX.control.move({ x: 195, y: 760 });
    onTheX.tick();
    expect(onTheX.scrolled).toEqual([]);

    const top = drag(2);
    top.control.down({ x: 40, y: 250 });
    top.control.move({ x: 40, y: 20 });
    top.tick();
    expect(top.scrolled.every((dy) => dy < 0)).toBe(true);
    expect(top.scrolled.length).toBeGreaterThan(0);
  });

  it("is a tap, not a drag, when the pointer moves under 6 px", () => {
    const { control, ends, sent } = drag(1);

    control.down({ x: 20, y: 150 });
    control.move({ x: 23, y: 154 });

    expect(control.up({ x: 23, y: 154 })).toBe("tap");
    expect(ends).toEqual([]);
    expect(sent()).toEqual(["huevos", "patatas", "aceite"]);
  });

  // Escape puts the row back, and says it was a drag, so the click the
  // browser sends when the pointer is let go doesn't open the menu.
  it("goes back where it was picked up on Escape, as a drag, not a tap", () => {
    const { control, ends } = drag(0);

    control.down({ x: 20, y: 50 });
    control.move({ x: 20, y: 260 });

    expect(control.cancel()).toBe("drag");
    expect(ends).toEqual([{ kind: "cancel", from: 0 }]);

    const tap = drag(0);
    tap.control.down({ x: 20, y: 50 });
    expect(tap.control.cancel()).toBe("tap");
  });
});
