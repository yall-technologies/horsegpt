import { defineConfig, devices } from "@playwright/test";
import { leftOut } from "./tests/e2e/run-modes";

// Click-through tests against the dev stand-in (no database needed): phone viewport only, no seeded test member.
//   node scripts/mock-w2b-server.mjs
//   NEXT_PUBLIC_SUPABASE_URL=http://localhost:55701 NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=mock SUPABASE_SECRET_KEY=mock-secret-key npx next dev -p 55702
//   MOCK_SUPABASE=http://localhost:55701 BASE_URL=http://localhost:55702 PW_EXECUTABLE_PATH=/opt/pw-browsers/chromium npx playwright test -c playwright.mock.config.ts quick-log.spec.ts
export default defineConfig({
  testDir: "tests/e2e",
  testIgnore: leftOut(),
  fullyParallel: false,
  workers: 1,
  reporter: "list",
  use: {
    baseURL: process.env.BASE_URL ?? "http://localhost:55702",
    trace: "retain-on-failure",
    ...(process.env.PW_EXECUTABLE_PATH ? { launchOptions: { executablePath: process.env.PW_EXECUTABLE_PATH } } : {}),
  },
  projects: [{ name: "phone", testIgnore: leftOut({ phone: true }), use: { ...devices["Pixel 7"], viewport: { width: 390, height: 844 } } }],
});
