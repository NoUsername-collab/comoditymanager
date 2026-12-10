import { defineConfig, devices } from "@playwright/test";

/**
 * Playwright config for the static test-data pages (test-data/*.html).
 *
 * They are plain files opened with file://, so this config needs neither the
 * dev server nor the admin sign-in that playwright.config.ts sets up.
 *
 *   npm run test:e2e:test-data
 */
export default defineConfig({
  testDir: "./e2e",
  testMatch: /test-data-.*\.spec\.ts/,
  timeout: 60_000,
  expect: { timeout: 5_000 },
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  reporter: process.env.CI ? "line" : "list",
  outputDir: "test-results/test-data",
  use: {
    ...devices["Desktop Chrome"],
    screenshot: "only-on-failure",
  },
});
