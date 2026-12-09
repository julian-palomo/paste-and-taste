// Dragging a row of the recipe form by its handle (DESIGN.md, section 10, the
// form), written like sign-in/code.ts: what it touches is passed in, so tests
// drive it with plain points and no DOM. form-rows.tsx gives it the browser's
// pointer events, the rows' boxes and requestAnimationFrame.
//
// A press becomes a drag only once the pointer has moved 6 px; under that it
// is a tap, which opens the handle's menu as a click does. While it drags,
// the row is placed past each neighbour's middle, the page scrolls near the
// top and just above the ×, and the × says when the pointer is over it.
// Let go over the ×, the row is removed; anywhere else it stays where it was
// taken to. Escape, or a lost pointer, puts it back where it was picked up.

type Point = { x: number; y: number };
// Boxes in the viewport's coordinates, as getBoundingClientRect gives them.
type Box = { top: number; bottom: number };
type Zone = Box & { left: number; right: number };

export type DragEnd =
  | { kind: "remove" }
  | { kind: "keep"; to: number }
  | { kind: "cancel"; from: number };

// Past this, a press is a drag; under it, a tap.
const THRESHOLD = 6;
// The band near an edge where the page scrolls, and the most it scrolls in a
// frame, at the band's outer edge.
const EDGE = 80;
const MOST = 12;

export function createRowDrag(options: {
  from: number;
  rowRects: () => Box[];
  // The × with the line above it, while it shows.
  removeZone: () => Zone | null;
  viewportHeight: () => number;
  scrollBy: (dy: number) => void;
  // requestAnimationFrame, and a way to stop it.
  frame: (run: () => void) => () => void;
  onStart: () => void;
  onPlace: (to: number) => void;
  onOver: (over: boolean) => void;
  onEnd: (end: DragEnd) => void;
}) {
  const { from } = options;
  let start: Point | null = null;
  let last: Point | null = null;
  let started = false;
  let at = from;
  let over = false;
  let stopFrames: (() => void) | null = null;

  const inZone = (point: Point) => {
    const zone = options.removeZone();
    return (
      zone !== null &&
      point.x >= zone.left &&
      point.x <= zone.right &&
      point.y >= zone.top &&
      point.y <= zone.bottom
    );
  };

  // The row goes past every other row whose middle is above the pointer.
  // During a drag the rows keep the order they were picked up in, so the
  // box to leave out is the row's own, at `from`, wherever it is placed now:
  // leaving out the box at its current place would count its own and miss a
  // neighbour's, and a row taken past a neighbour and back lands one off.
  const place = (point: Point) => {
    const to = options
      .rowRects()
      .filter((box, i) => i !== from && (box.top + box.bottom) / 2 < point.y).length;
    if (to !== at) {
      options.onPlace(to);
      at = to;
    }
  };

  // Up near the top. Down from the band just above the × (or the screen's
  // bottom when it isn't there) to the bottom, beside the × as well, since
  // the × is narrower than the screen and the handle is at its left edge;
  // never over the × itself.
  const speed = (point: Point) => {
    if (point.y < EDGE) return -MOST * ((EDGE - point.y) / EDGE);
    const zone = options.removeZone();
    const bottom = zone ? zone.top : options.viewportHeight();
    if (point.y < bottom - EDGE || inZone(point)) return 0;
    return MOST * Math.min(1, (point.y - (bottom - EDGE)) / EDGE);
  };

  const scroll = () => {
    stopFrames = null;
    if (!last) return;
    const dy = speed(last);
    if (dy === 0) return;
    options.scrollBy(dy);
    place(last);
    stopFrames = options.frame(scroll);
  };

  const stop = () => {
    stopFrames?.();
    stopFrames = null;
  };

  return {
    down(point: Point) {
      start = point;
      last = point;
    },
    move(point: Point) {
      if (!start) return;
      last = point;
      if (!started) {
        if (Math.hypot(point.x - start.x, point.y - start.y) < THRESHOLD) return;
        started = true;
        options.onStart();
      }
      const now = inZone(point);
      if (now !== over) {
        over = now;
        options.onOver(now);
      }
      if (!now) place(point);
      if (!stopFrames && speed(point) !== 0) stopFrames = options.frame(scroll);
    },
    // Says whether the press was a tap or a drag, so the handle knows whether
    // the click the browser sends next opens its menu.
    up(point: Point): "tap" | "drag" {
      stop();
      start = null;
      if (!started) return "tap";
      options.onEnd(inZone(point) ? { kind: "remove" } : { kind: "keep", to: at });
      return "drag";
    },
    // Says, as up does, whether a drag had started: after one, the click the
    // browser sends when the pointer is let go isn't a tap either.
    cancel(): "tap" | "drag" {
      stop();
      start = null;
      const was = started;
      if (started) options.onEnd({ kind: "cancel", from });
      started = false;
      return was ? "drag" : "tap";
    },
  };
}
