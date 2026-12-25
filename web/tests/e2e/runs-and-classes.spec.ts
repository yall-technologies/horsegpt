import { test, expect, type Page } from "@playwright/test";
import { checkA11y, signUpMember } from "./helpers";

// Runs and class results are two numbers everywhere a rider or horse is shown. Counts come from scripts/mock-run-counts.mjs (made-up names).
const REGISTRY = process.env.REGISTRY_SUPABASE_URL ?? "http://localhost:4010";
// entities.spec.ts leaves the shared stand-in failing
test.beforeEach(async () => {
  await fetch(`${REGISTRY}/rest/v1/rpc/__entities`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ p_key: "test-lookup-key", mode: "normal" }) }).catch(() => undefined);
});
const figure = (page: Page, label: string) => page.getByText(label, { exact: true }).first().locator("xpath=following-sibling::p[1]");
const noHorizontalScroll = async (page: Page) =>
  expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(1);

test("a horse shows runs and class results in search, on its results page and on its own page", async ({ page }) => {
  await signUpMember(page, "runs-horse");
  await page.goto("/results/find?q=sample q");
  const hit = page.getByRole("link", { name: /SAMPLE QUICK DASH.*198 runs.*217 class results/ });
  await expect(hit).toHaveCount(2); // its own page, and its list of results
  const name = await hit.first().getByText("SAMPLE QUICK DASH").boundingBox();
  expect(name!.width).toBeGreaterThan(110); // the numbers leave the name its room on a phone
  await noHorizontalScroll(page);
  await checkA11y(page, "find with both numbers");
  await hit.last().click();
  for (const path of [null, "/horse/c0ffee000001"]) {
    if (path) await page.goto(path);
    await expect(figure(page, "Runs")).toHaveText("198");
    await expect(figure(page, "Class results")).toHaveText("217");
    await expect(page.getByText("One run can count in several classes").first()).toBeVisible();
    await noHorizontalScroll(page);
    await checkA11y(page, `both numbers ${path ?? "results page"}`);
  }
});

test("a rider's horses show both numbers, and a list with no nightly count is counted from its lines", async ({ page, context, baseURL }) => {
  await signUpMember(page, "runs-rider");
  await page.goto("/person/c0ffee000010");
  await expect(figure(page, "Runs")).toHaveText("301");
  await expect(page.getByRole("link", { name: /SAMPLE QUICK DASH.*198 runs.*217 class results/ })).toBeVisible();
  await page.goto("/person/c0ffee000014"); // two lists of three lines; two of the lines are one run in two classes
  await expect(figure(page, "Runs in the longest list")).toHaveText("2");
  await expect(figure(page, "Class results in the longest list")).toHaveText("3");
  await noHorizontalScroll(page);
  await context.addCookies([{ name: "hg_lang", value: "es", url: baseURL! }]);
  await page.reload();
  await expect(page.getByText("Resultados por clase en la lista más larga")).toBeVisible();
});

test("an event keeps practice and poles out of its runs; standings, sires and chat search name what they count", async ({ page }) => {
  await signUpMember(page, "runs-event");
  await page.goto("/results/event/barrel/long-sample");
  const fact = (label: string) => page.getByRole("term").filter({ hasText: new RegExp(`^${label}$`) }).locator("xpath=following-sibling::dd[1]");
  for (const [label, n] of [["Runs", "2,101"], ["Class results", "2,102"], ["Poles runs", "12"], ["Practice runs", "30"]] as const) await expect(fact(label)).toHaveText(n);
  await noHorizontalScroll(page);
  await checkA11y(page, "event counts");
  await page.goto("/standings?board=barrel_horses");
  await expect(page.getByText("Horse · 40 class results")).toBeVisible();
  await page.goto(`/sires/${encodeURIComponent("sample rusty drifter")}`);
  await expect(page.getByRole("link", { name: /SAMPLE QUICK DASH.*198 runs.*217 class results/ })).toBeVisible();
  await noHorizontalScroll(page);
  await page.goto("/search?q=sample quick dash");
  await expect(page.getByText(/198 runs · 217 class results/).first()).toBeVisible();
});

test("a show we only hold the running order of never calls it runs", async ({ page }) => {
  await signUpMember(page, "runs-draw");
  await page.goto("/results/event/barrel/draw-sample");
  await expect(page.getByRole("term").filter({ hasText: /^In the running order$/ }).locator("xpath=following-sibling::dd[1]")).toHaveText("6");
  await expect(page.getByRole("term").filter({ hasText: /^Runs$/ })).toHaveCount(0);
  await expect(page.getByText("Sample Open: 3 lines")).toBeVisible();
  await noHorizontalScroll(page);
});
