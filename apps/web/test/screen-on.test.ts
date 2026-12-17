import { describe, expect, it, vi } from "vitest";
import { keepScreenOn } from "../src/recipes/screen-on.ts";

// A stand-in for navigator.wakeLock: each request resolves with a lock that
// counts its release, or rejects when `refuse` is set.
function wakeLock({ refuse = false } = {}) {
  const locks: { release: ReturnType<typeof vi.fn> }[] = [];
  return {
    locks,
    request: vi.fn(async (type: "screen") => {
      expect(type).toBe("screen");
      if (refuse) throw new DOMException("refused", "NotAllowedError");
      const lock = { release: vi.fn(async () => {}) };
      locks.push(lock);
      return lock;
    }),
  };
}

// A stand-in for document: its visibility and its visibilitychange listeners.
function page() {
  const listeners = new Set<() => void>();
  return {
    visibilityState: "visible" as "visible" | "hidden",
    addEventListener: (_: "visibilitychange", listener: () => void) => listeners.add(listener),
    removeEventListener: (_: "visibilitychange", listener: () => void) =>
      listeners.delete(listener),
    listeners,
    show(state: "visible" | "hidden") {
      this.visibilityState = state;
      for (const listener of listeners) listener();
    },
  };
}

const settled = () => new Promise((resolve) => setTimeout(resolve, 0));

describe("the screen kept on", () => {
  it("is asked for when the cooking mode opens", async () => {
    const lock = wakeLock();
    keepScreenOn(lock, page());
    await settled();
    expect(lock.request).toHaveBeenCalledTimes(1);
  });

  it("is asked for again when the page is visible again, not when it hides", async () => {
    const lock = wakeLock();
    const document = page();
    keepScreenOn(lock, document);
    await settled();
    document.show("hidden");
    await settled();
    expect(lock.request).toHaveBeenCalledTimes(1);
    document.show("visible");
    await settled();
    expect(lock.request).toHaveBeenCalledTimes(2);
  });

  it("is let go on leaving, and no longer asked for", async () => {
    const lock = wakeLock();
    const document = page();
    const stop = keepScreenOn(lock, document);
    await settled();
    stop();
    await settled();
    expect(lock.locks[0]?.release).toHaveBeenCalledTimes(1);
    expect(document.listeners.size).toBe(0);
    document.show("visible");
    await settled();
    expect(lock.request).toHaveBeenCalledTimes(1);
  });

  it("lets go of a lock that arrives after leaving", async () => {
    const lock = wakeLock();
    const stop = keepScreenOn(lock, page());
    stop();
    await settled();
    expect(lock.locks).toHaveLength(1);
    expect(lock.locks[0]?.release).toHaveBeenCalledTimes(1);
  });

  it("does nothing, and throws nothing, where the browser has no such API", async () => {
    const document = page();
    const stop = keepScreenOn(undefined, document);
    document.show("visible");
    await settled();
    expect(() => stop()).not.toThrow();
  });

  it("throws nothing when the browser refuses", async () => {
    const lock = wakeLock({ refuse: true });
    const document = page();
    const stop = keepScreenOn(lock, document);
    await settled();
    document.show("visible");
    await settled();
    expect(lock.request).toHaveBeenCalledTimes(2);
    expect(() => stop()).not.toThrow();
  });
});
