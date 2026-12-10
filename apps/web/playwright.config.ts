import { defineConfig, type ReporterDescription } from "@playwright/test";

// The browser tests (browser/, GLOSSARY.md "Browser test", AGENTS.md): the web
// app built and served by `vite preview`, as it deploys, against the real API
// code on a database the run throws away (`pnpm -C apps/api browser-api`).
// A port already in use stops the run: it is another session's or the owner's
// server, never one to reuse (AGENTS.md says what to do).
const CI = Boolean(process.env.CI);

export default defineConfig({
  testDir: "browser",
  fullyParallel: true,
  forbidOnly: CI,
  retries: 0,
  // In CI two at a time; locally, Playwright's own choice.
  ...(CI ? { workers: 2 } : {}),
  reporter: [["list"], ...(CI ? [["github"] satisfies ReporterDescription] : [])],
  use: {
    baseURL: "http://localhost:4173",
    // A phone first: 390 px wide, touch, the Spanish pages.
    viewport: { width: 390, height: 844 },
    deviceScaleFactor: 2,
    isMobile: true,
    hasTouch: true,
    locale: "es-ES",
    trace: "retain-on-failure",
  },
  projects: [{ name: "chromium", use: { browserName: "chromium" } }],
  webServer: [
    {
      // The same as `pnpm -C apps/api browser-api`, by its file.
      command: "node ../api/scripts/browser-api.ts",
      url: "http://127.0.0.1:8790/ready",
      reuseExistingServer: false,
      timeout: 60_000,
    },
    {
      command: "pnpm build && pnpm exec vite preview --port 4173 --strictPort",
      url: "http://localhost:4173/es/sign-in",
      reuseExistingServer: false,
      timeout: 180_000,
    },
  ],
});
