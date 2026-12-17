// The screen kept on while a cooking screen is open, through the Screen Wake
// Lock API (https://developer.mozilla.org/en-US/docs/Web/API/Screen_Wake_Lock_API),
// with the browser's objects passed in, so tests run it on Node.
//
// The browser lets go of the lock on its own when the page is hidden, so it is
// asked for again each time the page is visible. Where the browser has no
// such API, or refuses (a low battery, a page not yet tapped), nothing is
// shown and nothing breaks: the cooking mode works the same, with the screen
// going dark as it would.

type Lock = { release: () => Promise<void> };
type WakeLock = { request: (type: "screen") => Promise<Lock> };
type Page = {
  visibilityState: string;
  addEventListener: (type: "visibilitychange", listener: () => void) => void;
  removeEventListener: (type: "visibilitychange", listener: () => void) => void;
};

// Asks now and again on every return to the page; the function it returns
// lets go and stops asking, also of a lock that arrives after it is called.
export function keepScreenOn(wakeLock: WakeLock | undefined, page: Page): () => void {
  let stopped = false;
  let held: Lock | undefined;
  const ask = () => {
    if (!wakeLock || stopped) return;
    wakeLock.request("screen").then(
      (lock) => {
        if (stopped) {
          lock.release().catch(() => {});
          return;
        }
        held = lock;
      },
      () => {},
    );
  };
  const onVisible = () => {
    if (page.visibilityState === "visible") ask();
  };
  ask();
  page.addEventListener("visibilitychange", onVisible);
  return () => {
    stopped = true;
    page.removeEventListener("visibilitychange", onVisible);
    held?.release().catch(() => {});
    held = undefined;
  };
}
