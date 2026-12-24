import { defineConfig, devices } from "@playwright/test";
import { devicesFor } from "./tests/e2e/browsers";
import { leftOut } from "./tests/e2e/run-modes";

const seat = devicesFor(process.env.PW_BROWSER);

// Click-through tests. CI starts a local Supabase stack, the test stand-ins and the app first.
export default defineConfig({
  testDir: "tests/e2e",
  // Files whose test setup isn't running this time are left out (tests/e2e/run-modes.ts).
  testIgnore: leftOut(),
  // Makes the seeded test member the per-flow tests sign in as (tests/fixtures/seed.ts).
  globalSetup: "./tests/e2e/global-setup.ts",
  fullyParallel: false,
  workers: 1,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [["list"], ["html", { open: "never" }]] : "list",
  use: {
    baseURL: process.env.BASE_URL ?? "http://localhost:3000",
    // The browser's own clock zone. The app's TzCookie copies it to the server, and the seeds use Chicago dates;
    // without this the CI browser runs on UTC and "today" rolls over ~6 PM Chicago (evening runs failed).
    timezoneId: "America/Chicago",
    trace: "retain-on-failure",
    // Machines without Playwright's own browser download can point at an installed Chrome.
    ...(process.env.PW_EXECUTABLE_PATH ? { launchOptions: { executablePath: process.env.PW_EXECUTABLE_PATH } } : {}),
    screenshot: "only-on-failure",
    // Local runs can use an installed Chrome instead of Playwright's download: CHROME=/usr/bin/google-chrome
    ...(process.env.CHROME ? { launchOptions: { executablePath: process.env.CHROME } } : {}),
  },
  projects: process.env.PW_RECORD
    // Screen recordings (scripts/record-flow.mjs): video on, at the checklist's phone and laptop sizes.
    ? [
      { name: "record-phone", testIgnore: leftOut({ phone: true }), use: { ...devices["Pixel 7"], viewport: { width: 390, height: 844 }, video: { mode: "on", size: { width: 390, height: 844 } } } },
      { name: "record-laptop", use: { ...devices["Desktop Chrome"], viewport: { width: 1440, height: 900 }, video: { mode: "on", size: { width: 1440, height: 900 } } } },
    ]
    : [
      { name: "phone", testIgnore: leftOut({ phone: true }), use: { ...devices[seat.phone] } },
      { name: "laptop", use: { ...devices[seat.laptop], viewport: { width: 1366, height: 900 } } },
    ],
});
