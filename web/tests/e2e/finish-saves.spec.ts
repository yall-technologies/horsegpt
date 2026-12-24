import { test, expect } from "@playwright/test";

// Taps are not lost when a member leaves fast on a slow signal. Runs against the dev stand-in (see plans.spec.ts).
const MOCK = process.env.MOCK_SUPABASE;
const SLOW_MS = 400;

test("three quick ticks on a slow signal: the browser asks before leaving, and staying keeps all three", async ({ page, baseURL, context }) => {
  const cookie = (await (await fetch(`${MOCK}/__cookie`)).json()) as { name: string; value: string };
  await context.addCookies([{ name: cookie.name, value: cookie.value, url: baseURL! }]);
  await page.goto("/barn/feed");
  await page.waitForLoadState("networkidle");
  const boxes = page.getByRole("main").getByRole("checkbox");
  const states = () => boxes.evaluateAll((all) => all.slice(0, 3).map((b) => b.getAttribute("aria-checked") === "true"));
  const want = (await states()).map((on) => !on);
  const net = await context.newCDPSession(page);
  await net.send("Network.enable");
  await net.send("Network.emulateNetworkConditions", { offline: false, latency: SLOW_MS, downloadThroughput: -1, uploadThroughput: -1 });
  let asked = 0;
  page.once("dialog", (d) => { asked++; void d.dismiss(); });
  for (const i of [0, 1, 2]) await boxes.nth(i).click();
  await page.goto("/tools").catch(() => {});
  expect(asked).toBe(1);
  await expect(page).toHaveURL(/\/barn\/feed/);
  await page.waitForLoadState("networkidle");
  await page.waitForTimeout(SLOW_MS * 5);
  await page.goto("/barn/feed");
  expect(await states()).toEqual(want);
});
