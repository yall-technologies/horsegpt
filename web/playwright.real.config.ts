import { defineConfig, devices } from "@playwright/test";
import { leftOut } from "./tests/e2e/run-modes";

// Real-data proof runs against a deployed preview with an existing test account (see REAL_* in tests/e2e/helpers.ts).
// No local database and no global setup. Every test keeps a screenshot and a video, phone and laptop.
export default defineConfig({
  testDir: "tests/e2e",
  testIgnore: leftOut(),
  fullyParallel: false,
  workers: 1,
  retries: 0,
  timeout: 90_000,
  expect: { timeout: 15_000 },
  reporter: [["list"], ["json", { outputFile: process.env.REAL_REPORT ?? "real-results.json" }]],
  outputDir: process.env.REAL_OUT ?? "test-results-real",
  use: { baseURL: process.env.BASE_URL, screenshot: "on", video: "on", trace: "off" },
  projects: [
    { name: "phone", testIgnore: leftOut({ phone: true }), use: { ...devices["Pixel 7"] } },
    { name: "laptop", use: { ...devices["Desktop Chrome"], viewport: { width: 1366, height: 900 } } },
  ],
});
