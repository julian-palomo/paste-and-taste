import { configDefaults, defineConfig } from "vitest/config";

// Its own config, so vitest doesn't load vite.config.ts: the tests render
// components on Node and need neither the Workers runtime nor the route
// generator.
// browser/ holds the browser tests, which Playwright runs (playwright.config.ts).
export default defineConfig({ test: { exclude: [...configDefaults.exclude, "browser/**"] } });
