import { describe, expect, it } from "vitest";
import {
  type AutofillSteps,
  createPasskeyAutofill,
  type PasskeyAutofill,
  passkeyButton,
  wireAutofill,
} from "../src/sign-in/passkey-autofill.ts";
import type { Options, Result } from "../src/sign-in/passkey-flow.ts";

const limits = { renewAfterMs: 240_000, maxOptions: 4, earlyEndMs: 10_000 };

// Lets every promise that is ready run.
const settle = () => new Promise((resolve) => setTimeout(resolve, 0));

function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((r) => {
    resolve = r;
  });
  return { promise, resolve };
}

// The browser and the API, recorded. A pending get rejects with an
// AbortError when its signal is aborted, as the browser's does. The timer is
// fired by hand: `elapse` runs every timer that is set, as if its time came.
function harness(steps: Partial<AutofillSteps> = {}) {
  const log: string[] = [];
  const gets: {
    optionsJson: string;
    signal: AbortSignal;
    answer: (json: string | null) => void;
  }[] = [];
  const timers = new Map<number, { run: () => void; ms: number }>();
  const done: Result[] = [];
  const signIns: string[] = [];
  let handles = 0;
  let options = 0;
  const clock = { now: 0 };
  const all: AutofillSteps = {
    available: async () => true,
    getOptions: async () => {
      options += 1;
      log.push(`options ${options}`);
      return { ok: true, optionsJson: `challenge ${options}` };
    },
    get: (optionsJson, signal) =>
      new Promise((resolve, reject) => {
        log.push(`get ${optionsJson}`);
        signal.addEventListener("abort", () => {
          log.push(`abort ${optionsJson}`);
          reject(new DOMException("Aborted", "AbortError"));
        });
        gets.push({ optionsJson, signal, answer: resolve });
      }),
    handedOver: () => log.push("handed over"),
    signIn: async (json) => {
      signIns.push(json);
      log.push("sign in");
      return { ok: true };
    },
    done: (result) => done.push(result),
    now: () => clock.now,
    timer: {
      set: (run, ms) => {
        handles += 1;
        timers.set(handles, { run, ms });
        return handles;
      },
      clear: (handle) => {
        timers.delete(handle as number);
      },
    },
    ...steps,
  };
  const elapse = async () => {
    const due = [...timers.values()];
    timers.clear();
    for (const timer of due) timer.run();
    await settle();
  };
  return { steps: all, log, gets, timers, elapse, done, signIns, clock, options: () => options };
}

describe("the passkey autofill", () => {
  it("asks for nothing where the browser can't autofill a passkey", async () => {
    const h = harness({ available: async () => false });
    const autofill = createPasskeyAutofill(h.steps, limits);

    autofill.start();
    await settle();

    expect(h.options()).toBe(0);
    expect(h.gets).toHaveLength(0);
  });

  it("where it can, fetches options once and waits on a conditional request", async () => {
    const h = harness();
    createPasskeyAutofill(h.steps, limits).start();
    await settle();

    expect(h.log).toEqual(["options 1", "get challenge 1"]);
    expect(h.gets[0]?.signal.aborted).toBe(false);
  });

  it("renews the options before the 5-minute challenge expires", async () => {
    const h = harness();
    createPasskeyAutofill(h.steps, limits).start();
    await settle();

    expect([...h.timers.values()].map((timer) => timer.ms)).toEqual([240_000]);
    await h.elapse();

    expect(h.gets[0]?.signal.aborted).toBe(true);
    expect(h.log).toEqual([
      "options 1",
      "get challenge 1",
      "abort challenge 1",
      "options 2",
      "get challenge 2",
    ]);
  });

  it("stops after 4 options requests, the last request aborted", async () => {
    const h = harness();
    createPasskeyAutofill(h.steps, limits).start();
    await settle();

    // An hour of timers: only what is set can fire.
    for (let i = 0; i < 15; i++) await h.elapse();

    expect(h.options()).toBe(4);
    expect(h.gets.at(-1)?.signal.aborted).toBe(true);
    expect(h.timers.size).toBe(0);
  });

  it("spends one budget per page load, whatever hides and shows the page", async () => {
    const h = harness();
    const autofill = createPasskeyAutofill(h.steps, limits);

    for (let i = 0; i < 20; i++) {
      autofill.start();
      await settle();
      await autofill.stop();
    }
    autofill.start();
    await settle();

    expect(h.options()).toBe(4);
  });

  it("starts again with fresh options after a stop", async () => {
    const h = harness();
    const autofill = createPasskeyAutofill(h.steps, limits);
    autofill.start();
    await settle();

    await autofill.stop();
    expect(h.gets[0]?.signal.aborted).toBe(true);
    expect(h.timers.size).toBe(0);
    autofill.start();
    await settle();

    expect(h.log.slice(-2)).toEqual(["options 2", "get challenge 2"]);
  });

  // The button can be pressed while the page's first options are on their
  // way: nothing must start after the stop, and the button must wait for
  // that request, whose challenge cookie would replace its own.
  describe("stopped while its options are on their way", () => {
    it("never starts a request with them", async () => {
      const pending = deferred<Options>();
      const h = harness({ getOptions: () => pending.promise });
      const autofill = createPasskeyAutofill(h.steps, limits);
      autofill.start();
      await settle();

      const stopped = autofill.stop();
      pending.resolve({ ok: true, optionsJson: "late" });
      await stopped;
      await settle();

      expect(h.gets).toHaveLength(0);
      expect(h.timers.size).toBe(0);
    });

    it("settles its stop only once those options are back", async () => {
      const pending = deferred<Options>();
      const h = harness({ getOptions: () => pending.promise });
      const autofill = createPasskeyAutofill(h.steps, limits);
      autofill.start();
      await settle();

      let settled = false;
      const stopped = autofill.stop().then(() => {
        settled = true;
      });
      await settle();
      expect(settled).toBe(false);

      pending.resolve({ ok: true, optionsJson: "late" });
      await stopped;
      expect(settled).toBe(true);
    });
  });

  // A tab hidden and shown again while the first options are out: the second
  // request waits for the first, so the cookie that lands last is its own.
  it("a start right after a stop waits for the options still out", async () => {
    const first = deferred<Options>();
    let requests = 0;
    const h = harness({
      getOptions: () => {
        requests += 1;
        h.log.push(`options ${requests} sent`);
        return requests === 1
          ? first.promise.then((options) => {
              h.log.push("options 1 back");
              return options;
            })
          : Promise.resolve({ ok: true, optionsJson: "challenge 2" });
      },
    });
    const autofill = createPasskeyAutofill(h.steps, limits);
    autofill.start();
    await settle();

    void autofill.stop();
    autofill.start();
    await settle();
    expect(h.log).toEqual(["options 1 sent"]);

    first.resolve({ ok: true, optionsJson: "challenge 1" });
    await settle();
    expect(h.log).toEqual([
      "options 1 sent",
      "options 1 back",
      "options 2 sent",
      "get challenge 2",
    ]);
  });

  // The email field starts it on every focus.
  it("a start while it runs opens no second request", async () => {
    const h = harness();
    const autofill = createPasskeyAutofill(h.steps, limits);

    autofill.start();
    autofill.start();
    await settle();
    autofill.start();
    await settle();

    expect(h.log).toEqual(["options 1", "get challenge 1"]);
  });

  it("starts again after options it couldn't have", async () => {
    let fail = true;
    const h = harness();
    const getOptions = h.steps.getOptions;
    h.steps.getOptions = () =>
      fail ? Promise.resolve({ ok: false, error: "unreachable" }) : getOptions();
    const autofill = createPasskeyAutofill(h.steps, limits);
    autofill.start();
    await settle();

    fail = false;
    autofill.start();
    await settle();

    expect(h.log).toEqual(["options 1", "get challenge 1"]);
  });

  it("the button aborts it, and waits for its options, before its own request", async () => {
    const pending = deferred<Options>();
    const h = harness({
      getOptions: () => {
        h.log.push("autofill options");
        return pending.promise;
      },
    });
    const autofill = createPasskeyAutofill(h.steps, limits);
    autofill.start();
    await settle();

    const pressed = passkeyButton(autofill, async () => {
      h.log.push("button options");
      return { ok: true };
    });
    await settle();
    expect(h.log).toEqual(["autofill options"]);
    pending.resolve({ ok: true, optionsJson: "late" });
    await pressed;

    expect(h.log).toEqual(["autofill options", "button options"]);
  });

  it("the button aborts a pending request before its own", async () => {
    const h = harness();
    const autofill = createPasskeyAutofill(h.steps, limits);
    autofill.start();
    await settle();

    await passkeyButton(autofill, async () => {
      h.log.push("button options");
      return { ok: true };
    });

    expect(h.log).toEqual(["options 1", "get challenge 1", "abort challenge 1", "button options"]);
  });

  it("signs in with the passkey chosen, and renews no more", async () => {
    const h = harness();
    createPasskeyAutofill(h.steps, limits).start();
    await settle();

    h.gets[0]?.answer('{"id":"k"}');
    await settle();

    expect(h.signIns).toEqual(['{"id":"k"}']);
    expect(h.done).toEqual([{ ok: true }]);
    expect(h.timers.size).toBe(0);
    // The page says it is signing in before the API is asked.
    expect(h.log.slice(-2)).toEqual(["handed over", "sign in"]);
  });

  // An aborted request may still complete; its challenge was replaced, so
  // signing in with it would only show a false error.
  it("drops a passkey that comes back from a request it stopped", async () => {
    const h = harness({
      get: (optionsJson, signal) =>
        new Promise((resolve) => {
          h.gets.push({ optionsJson, signal, answer: resolve });
        }),
    });
    const autofill = createPasskeyAutofill(h.steps, limits);
    autofill.start();
    await settle();

    await autofill.stop();
    h.gets[0]?.answer('{"id":"late"}');
    await settle();

    expect(h.signIns).toEqual([]);
    expect(h.done).toEqual([]);
  });

  type End = (answer: (json: string | null) => void, fail: (error: unknown) => void) => void;
  it.each([
    ["ends with no passkey", ((answer) => answer(null)) as End],
    [
      "fails, as on a timeout",
      ((_, fail) => fail(new DOMException("Timed out", "NotAllowedError"))) as End,
    ],
  ])("starts a fresh request when one %s", async (_, end) => {
    const h = harness({
      get: (optionsJson, signal) =>
        new Promise((resolve, reject) => {
          h.log.push(`get ${optionsJson}`);
          h.gets.push({ optionsJson, signal, answer: resolve });
          ends.push(() => end(resolve, reject));
        }),
    });
    const ends: (() => void)[] = [];
    createPasskeyAutofill(h.steps, limits).start();
    await settle();

    h.clock.now += 61_000;
    ends[0]?.();
    await settle();

    expect(h.log).toEqual(["options 1", "get challenge 1", "options 2", "get challenge 2"]);
  });

  // A person never ends a conditional request: it waits until they pick. One
  // that ends within seconds is a browser that can't keep it, and renewing
  // at once would spend the page's budget in a second.
  it("doesn't renew a request that ends within 10 s, until the next start", async () => {
    const ends: (() => void)[] = [];
    const h = harness({
      get: (optionsJson) =>
        new Promise((resolve) => {
          h.log.push(`get ${optionsJson}`);
          ends.push(() => resolve(null));
        }),
    });
    const autofill = createPasskeyAutofill(h.steps, limits);
    autofill.start();
    await settle();

    h.clock.now += 2_000;
    ends[0]?.();
    await settle();
    expect(h.log).toEqual(["options 1", "get challenge 1"]);
    expect(h.timers.size).toBe(0);

    autofill.start();
    await settle();
    expect(h.log).toEqual(["options 1", "get challenge 1", "options 2", "get challenge 2"]);
  });

  it("does nothing when the options can't be had", async () => {
    const h = harness({ getOptions: async () => ({ ok: false, error: "too-many" }) });
    createPasskeyAutofill(h.steps, limits).start();
    await settle();

    expect(h.gets).toHaveLength(0);
    expect(h.done).toEqual([]);
    expect(h.timers.size).toBe(0);
  });
});

// Nothing starts by itself: no sheet on load for someone with no passkey, nor
// after a sign-out, which lands on a fresh load of the sign-in page. The
// person starts it by focusing the email field.
// Nothing starts by itself: no sheet on load for someone with no passkey, nor
// after a sign-out, nor from the focus the page gives the field after an
// error. The person starts it, with a tap in the email field or its first key.
describe("wireAutofill", () => {
  function page(visible = true) {
    const listeners = { visibility: [] as (() => void)[], touch: [] as (() => void)[] };
    const state = { visible };
    return {
      state,
      fire: (kind: keyof typeof listeners) => {
        for (const run of listeners[kind]) run();
      },
      page: {
        visible: () => state.visible,
        onVisibility: (run: () => void) => {
          listeners.visibility.push(run);
          return () => listeners.visibility.splice(listeners.visibility.indexOf(run), 1);
        },
        onEmailTouched: (run: () => void) => {
          listeners.touch.push(run);
          return () => listeners.touch.splice(listeners.touch.indexOf(run), 1);
        },
      },
    };
  }
  function recorded() {
    const calls: string[] = [];
    const autofill: PasskeyAutofill = {
      start: () => {
        calls.push("start");
      },
      stop: async () => {
        calls.push("stop");
      },
    };
    return { calls, autofill };
  }

  // The page's own focus, after an error, is no touch: only wiring happens.
  it("starts nothing when wired, whatever has the focus", () => {
    const { calls, autofill } = recorded();
    wireAutofill(autofill, page(true).page);

    expect(calls).toEqual([]);
  });

  it("starts on a tap in the email field, or its first key", () => {
    const { calls, autofill } = recorded();
    const p = page();
    wireAutofill(autofill, p.page);

    p.fire("touch");

    expect(calls).toEqual(["start"]);
  });

  it("on a tab shown again, resumes only what a touch had started", () => {
    const { calls, autofill } = recorded();
    const p = page();
    wireAutofill(autofill, p.page);

    p.state.visible = false;
    p.fire("visibility");
    p.state.visible = true;
    p.fire("visibility");
    expect(calls).toEqual(["stop"]);

    p.fire("touch");
    p.state.visible = false;
    p.fire("visibility");
    p.state.visible = true;
    p.fire("visibility");
    expect(calls).toEqual(["stop", "start", "stop", "start"]);
  });

  it("unwires its listeners and stops", () => {
    const { calls, autofill } = recorded();
    const p = page();
    const unwire = wireAutofill(autofill, p.page);

    unwire();
    p.fire("touch");

    expect(calls).toEqual(["stop"]);
  });
});

// With no connection, the server function's call rejects. A passkey handed
// over must still end in a page: the sign-in's result is "unreachable".
it("signs in to an unreachable result when the call rejects", async () => {
  const h = harness({
    signIn: async () => {
      throw new TypeError("Failed to fetch");
    },
  });
  createPasskeyAutofill(h.steps, limits).start();
  await settle();

  h.gets[0]?.answer('{"id":"k"}');
  await settle();

  expect(h.done).toEqual([{ ok: false, error: "unreachable" }]);
});
