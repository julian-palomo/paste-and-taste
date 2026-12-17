import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const css = readFileSync(new URL("../src/styles/tokens.css", import.meta.url), "utf8");

// The text between the braces of the block that starts with `opening`.
function block(opening: string): string {
  const start = css.indexOf(`${opening} {`);
  if (start === -1) throw new Error(`tokens.css has no "${opening} {" block`);
  let depth = 0;
  for (let index = css.indexOf("{", start); index < css.length; index++) {
    if (css[index] === "{") depth++;
    if (css[index] === "}" && --depth === 0) return css.slice(start, index);
  }
  throw new Error(`tokens.css never closes "${opening} {"`);
}

// A block's colours by name: "text" for --color-text.
function colorsIn(text: string) {
  return new Map(
    // #rrggbb, or #rrggbbaa for a colour with its own transparency (the
    // floating bars' shadow); contrast reads the first six digits.
    [...text.matchAll(/--color-([a-z-]+):\s*(#[0-9a-f]{6}(?:[0-9a-f]{2})?)\s*;/gi)].map(
      ([, name, hex]) => [name, hex],
    ),
  );
}

const modes = {
  light: colorsIn(block("@theme static")),
  dark: colorsIn(block("@media (prefers-color-scheme: dark)")),
};
type Mode = keyof typeof modes;

function color(mode: Mode, name: string): string {
  const hex = modes[mode].get(name);
  if (!hex) throw new Error(`tokens.css declares no ${mode} --color-${name} as #rrggbb`);
  return hex;
}

// WCAG 2's relative luminance and contrast ratio.
function luminance(hex: string): number {
  const [r = 0, g = 0, b = 0] = [1, 3, 5].map((start) => {
    const channel = Number.parseInt(hex.slice(start, start + 2), 16) / 255;
    return channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrast(mode: Mode, foreground: string, background: string): number {
  const [light, dark] = [
    luminance(color(mode, foreground)),
    luminance(color(mode, background)),
  ].sort((a, b) => b - a);
  return ((light ?? 0) + 0.05) / ((dark ?? 0) + 0.05);
}

describe.each(["light", "dark"] as const)("the %s colour tokens", (mode) => {
  // The pairs DESIGN.md, section 3, says reach 4.5:1; the main button's text
  // on its fill and on its hover fill; and on-accent on text, which no element
  // uses now.
  it.each([
    ["text", "surface"],
    ["text", "surface-raised"],
    ["text-muted", "surface"],
    ["text-muted", "surface-raised"],
    ["accent", "surface"],
    ["accent", "surface-raised"],
    ["on-accent", "accent"],
    ["on-accent", "text"],
    ["text", "accent-soft"],
    ["text", "accent-middle"],
    ["text", "chip"],
    ["on-accent-soft", "accent-soft"],
    ["on-accent-soft", "accent-middle"],
    ["danger", "surface"],
    ["danger", "surface-raised"],
    ["on-main-button", "main-button"],
    ["on-main-button", "main-button-hover"],
    ["on-danger-button", "danger-button"],
    ["on-danger-button", "danger-button-hover"],
  ])("%s on %s reaches 4.5:1", (foreground, background) => {
    expect(contrast(mode, foreground, background)).toBeGreaterThanOrEqual(4.5);
  });

  // Not text: WCAG asks 3:1 against what is next to them.
  it.each([
    ["border-control", "surface"],
    ["border-control", "surface-raised"],
    ["focus", "surface"],
    ["focus", "surface-raised"],
    ["main-button", "surface"],
    ["main-button-hover", "surface"],
    ["danger-button", "surface"],
    ["danger-button-hover", "surface"],
  ])("%s on %s reaches 3:1", (foreground, background) => {
    expect(contrast(mode, foreground, background)).toBeGreaterThanOrEqual(3);
  });
});

// The dark values DESIGN.md, section 3, gives. Every pair above would pass on
// other values too, so only the values themselves pin them.
it.each([
  ["surface", "#131711"],
  ["surface-raised", "#1c2219"],
  ["text", "#e9efe3"],
  ["text-muted", "#aab5a0"],
  ["accent", "#a9c79a"],
  ["on-accent", "#131711"],
  ["accent-soft", "#232d1e"],
  ["accent-middle", "#36452e"],
  ["on-accent-soft", "#a9c79a"],
  ["chip", "#303c2a"],
  ["border", "#2b3326"],
  ["border-control", "#879280"],
  ["danger", "#f2a093"],
  ["focus", "#a9c79a"],
])("the dark %s is %s", (name, hex) => {
  expect(color("dark", name)).toBe(hex);
});

// The main button's own role: in dark its fill is not the colour of links.
it.each([
  ["light", "main-button", "#3b7a1e"],
  ["light", "on-main-button", "#ffffff"],
  ["light", "main-button-hover", "#1f2a17"],
  ["dark", "main-button", "#456f37"],
  ["dark", "on-main-button", "#f4f8ef"],
  ["dark", "main-button-hover", "#4a7639"],
  // The danger button's own: in dark, danger itself is too pale to fill under
  // light text.
  ["light", "danger-button", "#b93226"],
  ["light", "on-danger-button", "#ffffff"],
  ["light", "danger-button-hover", "#8a2219"],
  ["dark", "danger-button", "#b3463a"],
  ["dark", "on-danger-button", "#f4f8ef"],
  ["dark", "danger-button-hover", "#bb4d40"],
  // The tiles a recipe's icon sits on, one colour per icon (recipe-icon.ts).
  ["light", "tile-green", "#e6f1d6"],
  ["light", "tile-peach", "#fbe6d4"],
  ["light", "tile-butter", "#fbf1cc"],
  ["light", "tile-blue", "#e4ecf5"],
  ["light", "tile-lilac", "#ece6f5"],
  ["dark", "tile-green", "#232d1e"],
  ["dark", "tile-peach", "#3a2a22"],
  ["dark", "tile-butter", "#37321e"],
  ["dark", "tile-blue", "#222c36"],
  ["dark", "tile-lilac", "#2e2838"],
] as const)("the %s %s is %s", (mode, name, hex) => {
  expect(color(mode, name)).toBe(hex);
});

it("the dark set declares exactly the colours the light set does", () => {
  expect([...modes.dark.keys()].sort()).toEqual([...modes.light.keys()].sort());
});

// A cooking screen is dark in both modes (<html data-scheme="dark">): the same
// dark values as the device's dark mode, never a colour of its own.
describe("the dark scheme a screen can ask for", () => {
  const forced = block(':root[data-scheme="dark"]');

  it("has exactly the dark mode's colours", () => {
    expect(colorsIn(forced)).toEqual(modes.dark);
  });

  it("darkens the browser's own surfaces too", () => {
    expect(forced).toMatch(/color-scheme:\s*dark;/);
  });
});

// The step of the cooking mode, read at arm's length (DESIGN.md, section 10).
it("has the step's two sizes", () => {
  const theme = block("@theme static");
  expect(theme).toMatch(/--text-step:\s*1\.875rem;/);
  expect(theme).toMatch(/--text-step--line-height:\s*1\.25;/);
  expect(theme).toMatch(/--text-step-long:\s*1\.5rem;/);
  expect(theme).toMatch(/--text-step-long--line-height:\s*1\.25;/);
});

// A misspelt family silently falls back to the system's typeface.
it.each(["sans", "display"])("--font-%s names first a family fonts.css declares", (role) => {
  const fonts = readFileSync(new URL("../src/styles/fonts.css", import.meta.url), "utf8");
  const declared = [...fonts.matchAll(/font-family:\s*"([^"]+)"/g)].map(([, family]) => family);
  const first = css.match(new RegExp(`--font-${role}:\\s*"([^"]+)"`))?.[1];
  expect(declared).toContain(first);
});

describe("motion", () => {
  const theme = block("@theme static");
  const reduced = block("@media (prefers-reduced-motion: reduce)");
  const animations = new Map(
    [...theme.matchAll(/--animate-([a-z-]+):\s*([^;]+);/g)].map(([, name = "", value = ""]) => [
      name,
      value,
    ]),
  );

  // The checkbox's bounce and draw; the sign-in notice's arrive, hop and
  // late draw, which starts once the card has arrived and the envelope hopped;
  // and the sheet's rise from the bottom.
  it("has the checkbox's, the notice's, the sheet's and the spinner's animations", () => {
    expect([...animations.keys()].sort()).toEqual([
      "appear-late",
      "arrive",
      "bounce",
      "draw",
      "draw-late",
      "hop",
      "rise",
      "turn",
    ]);
  });

  // The spinner: it shows only once a wait has gone on for a second, and then
  // turns. Its turn is the one animation that loops, so it can't fill both
  // ways: under reduced motion its element is hidden instead (pieces.test.tsx).
  it("shows the spinner after the patience token, and turns it in a loop", () => {
    expect(animations.get("appear-late")).toContain("var(--transition-duration-patience) both");
    expect(animations.get("turn")).toMatch(
      /^turn var\(--transition-duration-turn\) linear infinite$/,
    );
    expect(theme).toMatch(/--transition-duration-patience:\s*1000ms;/);
    expect(theme).toMatch(/--transition-duration-turn:\s*800ms;/);
    expect(theme).toMatch(/--spacing-spinner:\s*1\.125rem;/);
    expect(theme).toMatch(/--spacing-spinner-gap:\s*0\.625rem;/);
    expect(theme).toMatch(/--spinner-ring:\s*2\.5px;/);
    expect(theme).toMatch(/--spinner-track:\s*30%;/);
  });

  it("starts the notice's tick once the card and the hop are over", () => {
    expect(animations.get("draw-late")).toContain(
      "calc(var(--transition-duration-base) + var(--transition-duration-reaction))",
    );
  });

  // A 0s animation shows its last frame only with fill mode forwards or both;
  // with none it shows nothing of itself, and the element's own style stays.
  it.each([...animations].filter(([name]) => name !== "turn"))(
    "--animate-%s takes its duration from a duration token and fills both ways",
    (_, value) => {
      expect(value).toMatch(/^[a-z-]+ var\(--transition-duration-[a-z-]+\) /);
      expect(value.split(/\s+/)).toContain("both");
    },
  );

  it("with reduced motion, every duration token is zero", () => {
    const durations = [...theme.matchAll(/--transition-duration-([a-z-]+):/g)].map(
      ([, name]) => name,
    );
    expect(durations.length).toBeGreaterThan(0);
    for (const name of durations) {
      expect(reduced).toMatch(new RegExp(`--transition-duration-${name}:\\s*0s;`));
    }
  });
});

// A short code's digits, a little spaced (DESIGN.md, section 10).
it("declares the spacing of a short code", () => {
  expect(css).toMatch(/--tracking-code:\s*0\.15em;/);
});

// Rows and the sign-in notice's card: DESIGN.md section 5's 22px.
it("declares the radius of a row", () => {
  expect(block("@theme static")).toMatch(/--radius-row:\s*1\.375rem;/);
});

// The passage between pages: a cross-document view transition from the
// stylesheet, so it reaches every page change, the code's forms with no
// JavaScript included. It lasts a duration token, and under reduced motion
// it is switched off: the browser would run it anyway.
describe("the view transition between pages", () => {
  const app = readFileSync(new URL("../src/styles/app.css", import.meta.url), "utf8");

  // 300 ms: a token of its own, so the base duration stays 200 ms elsewhere.
  it("runs on navigations, for the page's own duration", () => {
    expect(app).toMatch(/@view-transition\s*{\s*navigation:\s*auto;\s*}/);
    expect(app).toMatch(
      /::view-transition-old\(root\),\s*::view-transition-new\(root\)\s*{[^}]*animation-duration:\s*var\(--transition-duration-page\)/,
    );
    expect(css).toMatch(/--transition-duration-page:\s*300ms;/);
    expect(css).toMatch(/--transition-duration-base:\s*200ms;/);
  });

  // No slide between pages (DESIGN.md, section 12): the browser's own
  // cross-fade, with only its duration set. This guards; it can't fail first.
  it("only fades: the rules set nothing but the duration, and no keyframes move a page", () => {
    const rules = [...app.matchAll(/::view-transition-[a-z-]+\([^)]*\)[^{]*{([^}]*)}/g)].map(
      ([, body = ""]) => body.trim(),
    );

    expect(rules.length).toBeGreaterThan(0);
    for (const body of rules) expect(body).toMatch(/^animation-duration:\s*var\([^)]*\);$/);
    expect(app).not.toMatch(/@keyframes/);
  });

  it("is off under reduced motion", () => {
    expect(app).toMatch(
      /@media\s*\(prefers-reduced-motion:\s*reduce\)\s*{\s*@view-transition\s*{\s*navigation:\s*none;\s*}/,
    );
  });
});

// The code step's button, waiting for the code from the first frame: CSS
// alone, only where scripts run, while the code field is empty. With no
// JavaScript it looks active, as the server answers for it.
describe("the code step's waiting button", () => {
  const app = readFileSync(new URL("../src/styles/app.css", import.meta.url), "utf8");
  const rule = /@media\s*\(scripting:\s*enabled\)\s*{([\s\S]*?)\n}/.exec(app)?.[1] ?? "";

  it("looks waiting while the field is empty, where scripts run", () => {
    expect(rule).toMatch(
      /form\[data-waits-for-code\]:has\(input\[name="code"\]:placeholder-shown\)\s+button\[type="submit"\]/,
    );
    expect(rule).toContain("var(--color-text-muted)");
    expect(rule).toContain("var(--color-border-control)");
  });
});

// The floating bars (DESIGN.md, section 5): 56 px tall, 14 px above the bottom
// edge, and the one shadow, on what floats over the page's content. Its colour
// is a token of its own, so dark mode has its own shadow: Tailwind writes a
// shadow utility from the token's value, and the var() inside follows the mode.
describe("the floating bars", () => {
  const theme = block("@theme static");

  it.each([
    ["light", "#1f2a172e"],
    ["dark", "#0000008c"],
  ] as const)("in %s, the shadow's colour is %s", (mode, hex) => {
    expect(color(mode, "shadow-float")).toBe(hex);
  });

  it("has one shadow, which reads its colour token", () => {
    expect([...theme.matchAll(/--shadow-([a-z-]+):/g)].map(([, name]) => name)).toEqual(["float"]);
    expect(theme).toMatch(/--shadow-float:\s*0 6px 20px var\(--color-shadow-float\);/);
  });

  it("is 56 px tall, 14 px above the bottom edge", () => {
    expect(theme).toMatch(/--spacing-bar:\s*3\.5rem;/);
    expect(theme).toMatch(/--spacing-bar-gap:\s*0\.875rem;/);
  });
});

// With viewport-fit=cover the page reaches the screen's edges, so what sits
// near one keeps clear of the notch and the home indicator itself.
describe("the safe area", () => {
  const app = readFileSync(new URL("../src/styles/app.css", import.meta.url), "utf8");
  const utility = (name: string) =>
    new RegExp(`@utility ${name} \\{([^}]*)\\}`).exec(app)?.[1] ?? "";

  it("lifts the bars above the bottom inset", () => {
    expect(utility("bottom-float")).toMatch(
      /var\(--spacing-bar-gap\)[\s\S]*env\(safe-area-inset-bottom\)/,
    );
  });

  it.each(["pb-under-bar", "scroll-pb-under-bar"])(
    "keeps %s clear of the bar, its gap and the bottom inset",
    (name) => {
      expect(utility(name)).toMatch(
        /var\(--spacing-bar\)[\s\S]*var\(--spacing-bar-gap\)[\s\S]*env\(safe-area-inset-bottom\)/,
      );
    },
  );

  // The browser scrolls a focused control only when it is out of the window,
  // and then lands its bottom at the scroll padding; a taller control beside
  // it in the same row, a step's text beside its "Nº", is already in the
  // window and isn't scrolled. The 4 rem above the bar keeps that one clear
  // (a 105 px text beside a 54 px number).
  it("scrolls a focused control 4 rem clear of the bar", () => {
    expect(utility("scroll-pb-under-bar")).toMatch(
      /env\(safe-area-inset-bottom\)\s*\+\s*4rem\s*\)/,
    );
  });

  // A phone with a notch, on its side: the page's padding and the bars'.
  it("pads the sides with the left and right insets too", () => {
    expect(utility("px-page")).toMatch(/env\(safe-area-inset-left\)/);
    expect(utility("px-page")).toMatch(/env\(safe-area-inset-right\)/);
  });
});
