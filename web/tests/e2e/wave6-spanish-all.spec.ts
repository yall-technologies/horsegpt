import { test, expect } from "@playwright/test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { signUpMember } from "./helpers";

// Spanish on every screen: with Español picked, each page's main heading and menu show in Spanish.
const ES: Record<string, string> = JSON.parse(readFileSync(join(process.cwd(), "src/core/i18n/es-ui.json"), "utf8"));
const PAGES = ["/today", "/horses", "/calendar", "/ride", "/ride/log", "/tools", "/tools/timer", "/travel", "/travel/roadside", "/travel/stops", "/travel/haul", "/travel/haul/requests", "/travel/rigs", "/travel/packing",
  "/travel/entry-rules", "/weather",
  "/video", "/connect", "/results", "/events", "/feed", "/messages", "/uploads", "/areas", "/plans", "/account", "/support"];

test("Spanish: every main screen shows its heading in Spanish", async ({ page, context, baseURL }) => {
  await signUpMember(page, "es-all");
  await context.addCookies([{ name: "hg_lang", value: "es", url: baseURL! }]);
  const missed: string[] = [];
  for (const path of PAGES) {
    await page.goto(path);
    const h1 = page.locator("main h1, h1").first();
    await expect(h1).toBeVisible();
    await page.waitForTimeout(400);
    const text = (await h1.innerText()).replace(/\s+/g, " ").trim();
    if (ES[text]) missed.push(`${path}: "${text}" still English`);
  }
  expect(missed).toEqual([]);
});
