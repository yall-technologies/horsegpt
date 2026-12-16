import { defineConfig } from "@playwright/test";

// Checklist screenshots for the rules area (not part of the e2e run): phone 390 px and laptop 1440 px, at 2x.
// BASE_URL=http://localhost:3104 npx playwright test -c tests/shots/rules.config.ts
export default defineConfig({
  testDir: ".",
  testMatch: "rules.shots.ts",
  workers: 1,
  timeout: 180_000,
  reporter: "line",
  use: { baseURL: process.env.BASE_URL ?? "http://localhost:3000", deviceScaleFactor: 2 },
  projects: [
    { name: "phone", use: { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true } },
    { name: "laptop", use: { viewport: { width: 1440, height: 900 } } },
  ],
});
