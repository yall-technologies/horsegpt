import { test, expect, type Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { signUpMember, sql } from "./helpers";

// Run log and timer: add a run, fix it, delete it, the division calculator, and a double tap on Save.

async function shot(page: Page, name: string) {
  await page.screenshot({ path: test.info().outputPath(`${name}.png`), fullPage: true });
}
// The app shell's sidebar scroll area is shared by every page and reported separately.
async function checkA11y(page: Page, label: string) {
  await expect(page).toHaveTitle(/\S/); // a save swaps the page title for a moment
  const r = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"])
    .exclude("[class*='-mx-1'][class*='overflow-y-auto']").analyze();
  const bad = r.violations.filter((v) => v.impact === "serious" || v.impact === "critical");
  expect(bad.map((v) => `${label}: ${v.id} (${v.nodes.length}) ${v.help} ${v.nodes.map((n) => n.target.join(" ")).join(" | ")}`)).toEqual([]);
}
const runsOf = (email: string) => sql<{ id: string; ms: number; event_name: string | null; splits_ms: number[] | null }>(
  `select t.id, t.run_time_ms ms, t.event_name, t.splits_ms from horsegpt.training_logs t join auth.users u on u.id = t.rider_id
    where u.email = $1 and t.kind = 'run' order by t.created_at`, [email]);

test("add a run, fix it, then delete it with a second tap", async ({ page }) => {
  const email = await signUpMember(page, "tools-runlog");
  await page.goto("/tools/runs");
  await page.getByLabel("Time in seconds").fill("16.25");
  await page.getByLabel("Where (optional)").fill("Jackpot night");
  await page.getByRole("button", { name: "Save run" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Saved." })).toContainText("16.250");
  await expect(page.getByTestId("run-list").getByRole("listitem")).toHaveCount(1);
  expect(await runsOf(email)).toMatchObject([{ ms: 16250, event_name: "Jackpot night" }]);
  await checkA11y(page, "runs");
  await shot(page, "runs");

  await page.getByRole("link", { name: /^Edit 16\.25 s/ }).click();
  await expect(page.getByRole("heading", { name: "Edit a run", level: 1 })).toBeVisible();
  await expect(page.getByLabel("Time in seconds")).toHaveValue("16.250");
  // Splits that don't add up are refused and what was typed stays.
  await page.getByLabel("Time in seconds").fill("15.9");
  await page.getByLabel("Split times (optional)").fill("3, 3");
  await page.getByRole("button", { name: "Save changes" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Not saved." })).toContainText("add up to");
  await expect(page.getByLabel("Time in seconds")).toHaveValue("15.9");
  await page.getByLabel("Split times (optional)").fill("3.1, 4.5, 5.2, 3.1");
  await page.getByRole("button", { name: "Save changes" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Changed: 15.900 s" })).toBeVisible();
  expect(await runsOf(email)).toMatchObject([{ ms: 15900, splits_ms: [3100, 4500, 5200, 3100] }]);
  await checkA11y(page, "run-edit");
  await shot(page, "run-edit");

  await page.goto("/tools/runs");
  await page.getByRole("button", { name: /^Delete 15\.90 s/ }).click();
  expect(await runsOf(email)).toHaveLength(1); // one tap deletes nothing
  await page.getByRole("button", { name: /Tap again to delete/ }).click();
  await expect(page.getByRole("heading", { name: "No runs yet" })).toBeVisible();
  expect(await runsOf(email)).toHaveLength(0);
});

test("a run that isn't yours shows not found", async ({ page }) => {
  await signUpMember(page, "tools-runnone");
  await page.goto("/tools/runs/00000000-0000-4000-8000-000000000000");
  await expect(page.getByRole("heading", { name: "That run isn't on your list" })).toBeVisible();
});

test("which D: usual splits, then a full second", async ({ page }) => {
  await signUpMember(page, "tools-divs");
  await page.goto("/tools/runs");
  await page.getByLabel("Fastest time of the class (the 1D time)").fill("15");
  await page.getByLabel("Your time").fill("16.2");
  await expect(page.getByText("16.200 s lands in the 3D.")).toBeVisible();
  await page.getByLabel("Divisions", { exact: true }).selectOption("3");
  await expect(page.getByText("16.200 s lands in the 2D.")).toBeVisible();
  await page.getByLabel("Split between divisions").selectOption("half");
  await expect(page.getByText("16.200 s lands in the 3D.")).toBeVisible();
});

test("timer: a double tap on Save puts the run in the log once, also after a reload", async ({ page }) => {
  const email = await signUpMember(page, "tools-twice");
  await page.goto("/tools/timer");
  const pad = page.locator("button[data-tap]");
  await pad.click();
  await page.waitForTimeout(300);
  await page.getByRole("button", { name: "Stop" }).click();
  await expect(page.getByText("Done", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: /^Save .* run$/ }).dblclick();
  await expect(page.getByRole("status").filter({ hasText: "Saved." })).toBeVisible();
  await page.reload();
  await expect(page.getByRole("status").filter({ hasText: "This run is in your log." })).toBeVisible();
  await expect(page.getByRole("button", { name: /^Save .* run$/ })).toHaveCount(0);
  expect(await runsOf(email)).toHaveLength(1);
  await checkA11y(page, "timer-saved");
  await shot(page, "timer-saved");
  await page.getByRole("button", { name: "Time another run" }).click();
  await expect(page.getByTestId("timer-display")).toHaveText("0.00");
});
