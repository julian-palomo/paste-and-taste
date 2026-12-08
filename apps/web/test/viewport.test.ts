import { expect, it } from "vitest";
import { VIEWPORT } from "../src/head.ts";

// viewport-fit=cover lays the page out to the full screen, under the notch
// and the home indicator, so env(safe-area-inset-*) holds their size for the
// floating bars (WebKit, "Designing Websites for iPhone X":
// https://webkit.org/blog/7929/designing-websites-for-iphone-x/).
it("lays the page out to the full screen", () => {
  expect(VIEWPORT).toBe("width=device-width, initial-scale=1, viewport-fit=cover");
});
