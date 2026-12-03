import { describe, expect, it } from "vitest";
import { codeWritten, pressBeforeCode, watchCode } from "../src/sign-in/code.ts";

// The code step's button waits for the six digits (DESIGN.md, section 10).
describe("codeWritten", () => {
  it.each([
    ["", false],
    ["12345", false],
    ["123456", true],
    [" 123456 ", true],
    ["abcdef", false],
    ["1234567", false],
    ["123 456", false],
  ])("%j is %s", (value, written) => {
    expect(codeWritten(value)).toBe(written);
  });
});

describe("watchCode", () => {
  function field(value = "") {
    const state = { value, input: [] as (() => void)[], pageshow: [] as (() => void)[] };
    return {
      state,
      field: {
        value: () => state.value,
        onInput: (run: () => void) => {
          state.input.push(run);
          return () => state.input.splice(state.input.indexOf(run), 1);
        },
        onPageShow: (run: () => void) => {
          state.pageshow.push(run);
          return () => state.pageshow.splice(state.pageshow.indexOf(run), 1);
        },
      },
    };
  }

  // A value the browser restored, or filled before the page's script ran.
  it("reports at once what the field already holds", () => {
    const seen: boolean[] = [];
    watchCode(field("123456").field, (yes) => seen.push(yes));

    expect(seen).toEqual([true]);
  });

  it("reports on every input: typing, pasting, the browser's one-time-code fill", () => {
    const seen: boolean[] = [];
    const f = field();
    watchCode(f.field, (yes) => seen.push(yes));

    f.state.value = "123";
    for (const run of f.state.input) run();
    f.state.value = "123456";
    for (const run of f.state.input) run();

    expect(seen).toEqual([false, false, true]);
  });

  it("reports again when the page comes back from the back/forward cache", () => {
    const seen: boolean[] = [];
    const f = field();
    watchCode(f.field, (yes) => seen.push(yes));

    f.state.value = "654321";
    for (const run of f.state.pageshow) run();

    expect(seen).toEqual([false, true]);
  });

  it("unwires", () => {
    const seen: boolean[] = [];
    const f = field();
    const unwire = watchCode(f.field, (yes) => seen.push(yes));

    unwire();

    expect(f.state.input).toEqual([]);
    expect(f.state.pageshow).toEqual([]);
  });
});

// Caught on the button's click, which comes before the browser's own
// validation and before the form's submit: an empty field shows our words,
// and no working state starts for a press that sends nothing.
describe("pressBeforeCode", () => {
  const act = () => {
    const done: string[] = [];
    return {
      done,
      act: {
        stop: () => done.push("stop"),
        focusField: () => done.push("focus"),
        say: () => done.push("say"),
      },
    };
  };

  it("before the code is written: sends nothing, focuses the field and says why", () => {
    const { done, act: steps } = act();

    pressBeforeCode(false, steps);

    expect(done).toEqual(["stop", "focus", "say"]);
  });

  it("once it is written: lets the form post", () => {
    const { done, act: steps } = act();

    pressBeforeCode(true, steps);

    expect(done).toEqual([]);
  });
});
