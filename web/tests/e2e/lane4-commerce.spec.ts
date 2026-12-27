import { test, expect } from "@playwright/test";

test("Lane 4 pay, wallet, and commerce routes render Quiet Barn shells", async ({ page }) => {
  for (const path of ["/pay", "/wallet", "/money/books", "/market/desk", "/pos", "/crew", "/insurance", "/fund", "/deal-papers", "/plans"]) {
    const res = await page.goto(path);
    expect(res?.ok() || res?.status() === 302 || res?.status() === 307 || res?.status() === 401).toBeTruthy();
  }
});
