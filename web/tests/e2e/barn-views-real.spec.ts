import { test, expect, type Page } from "@playwright/test";
import { REAL, signInReal } from "./helpers";

// Real-data checks for the deeper barn views: aisle TV feed board, night-check rounds per horse,
// barn map turnout warnings, and shifts + hours CSV. Runs only on a deployed preview with the
// test account (REAL_* env, see helpers.ts). Uses the account's Sample horses; test rows say "not real"
// and each test removes what it made.
test.skip(!REAL, "real-data run only");
const base = () => test.info().project.use.baseURL ?? process.env.BASE_URL ?? "";
const tag = () => `test, not real ${test.info().project.name} ${Date.now().toString(36)}`;

async function removeWith(page: Page, name: string | RegExp, deleteLabel: string) {
  const item = page.getByRole("listitem", { name }).first();
  await item.getByRole("button", { name: /^Edit / }).first().click();
  const dlg = page.getByRole("dialog");
  await dlg.getByRole("button", { name: deleteLabel }).click();
  await dlg.getByRole("button", { name: "Tap again to delete" }).click();
  await expect(dlg).toBeHidden({ timeout: 20_000 });
}
/** Remove test rows a failed earlier run left behind (names start with the given words and say "test, not real"). */
async function sweep(page: Page, prefix: string, deleteLabel: string) {
  const left = new RegExp(`^${prefix} \\(test, not real`);
  for (let n = 0; n < 10 && (await page.getByRole("listitem", { name: left }).count()) > 0; n++) {
    await removeWith(page, left, deleteLabel);
    await page.reload();
  }
}

test("feed board: the aisle TV screen shows this barn's feeding and leaves cleanly", async ({ page }) => {
  await signInReal(page, base());
  await page.goto("/barn/feed?view=tv");
  const tv = page.getByTestId("feed-tv");
  await expect(tv).toBeVisible({ timeout: 20_000 });
  await expect(tv.getByText(/\d+ of \d+ fed/)).toBeVisible();
  await expect(tv.getByText(/updates by itself in \d+ seconds/)).toBeVisible();
  await page.screenshot({ path: test.info().outputPath("feed-tv.png"), fullPage: true });
  await tv.getByRole("link", { name: "Leave the TV screen" }).click();
  await expect(page).toHaveURL(/\/barn\/feed(?!\?view=tv)/);
});

test("night check: tick Sample Pepper fine and Sample Tuff with a problem, both saved after reload", async ({ page }) => {
  const dlg = page.getByRole("dialog");
  await signInReal(page, base());
  await page.goto("/barn/checklists");
  await sweep(page, "Night check", "Delete checklist");
  await page.getByRole("button", { name: "Make a checklist" }).first().click();
  await dlg.getByRole("button", { name: "Night check" }).click();
  const name = `Night check (${tag()})`;
  await dlg.getByLabel("Name").fill(name);
  await page.getByRole("button", { name: "Save checklist" }).click();
  const card = page.getByRole("listitem", { name }).first();
  await expect(card).toBeVisible({ timeout: 20_000 });
  await card.getByRole("button", { name: /Look at every horse/ }).click();
  await card.getByRole("button", { name: "Sample Pepper is fine: Look at every horse" }).click();
  await expect(card.getByText(/Tick each horse: 1 of \d+ done/)).toBeVisible({ timeout: 20_000 });
  await card.getByRole("button", { name: "Something's wrong with Sample Tuff: Look at every horse" }).click();
  await card.getByLabel("What looked wrong with Sample Tuff").fill(`Sample note: limping left front (${tag()})`);
  await card.getByRole("button", { name: "Save and tell the owner" }).click();
  await expect(page.getByText(/A note is on the horse's record/)).toBeVisible({ timeout: 20_000 });
  await page.reload();
  const again = page.getByRole("listitem", { name }).first();
  await expect(again.getByText(/Tick each horse: 2 of \d+ done, 1 with a problem/)).toBeVisible();
  await page.screenshot({ path: test.info().outputPath("night-check.png"), fullPage: true });
  await page.goto("/barn/checklists?view=history");
  await expect(page.getByText(/Sample note: limping left front/).first()).toBeVisible();
  await page.goto("/barn/checklists");
  await removeWith(page, name, "Delete checklist");
  await expect(page.getByRole("listitem", { name })).toHaveCount(0, { timeout: 20_000 });
});

test("barn map: a kicker in a turnout group shows a warning, then is cleaned up", async ({ page }) => {
  const dlg = page.getByRole("dialog");
  await signInReal(page, base());
  await page.goto("/barn/places");
  await sweep(page, "Sample group", "Delete group");
  await page.getByRole("button", { name: "Turnout notes for Sample Tuff" }).click();
  await dlg.getByLabel("Kicks other horses").check();
  await dlg.getByRole("button", { name: "Save notes" }).click();
  await expect(dlg).toBeHidden({ timeout: 20_000 });
  const group = `Sample group (${tag()})`;
  await page.getByRole("button", { name: "Add a turnout group" }).click();
  await dlg.getByLabel("Group name").fill(group);
  await dlg.getByLabel("Sample Tuff").check();
  await dlg.getByLabel("Sample Pepper").check();
  await dlg.getByRole("button", { name: "Add group" }).click();
  await expect(page.getByRole("listitem", { name: group })).toBeVisible({ timeout: 20_000 });
  const warn = page.getByRole("status", { name: "Turnout warnings" });
  await expect(warn).toContainText("Sample Tuff kicks other horses and goes out with Sample Pepper", { timeout: 20_000 });
  await page.reload();
  await expect(warn).toContainText("Sample Tuff kicks other horses");
  await page.screenshot({ path: test.info().outputPath("turnout-warning.png"), fullPage: true });
  await removeWith(page, group, "Delete group");
  await expect(page.getByRole("listitem", { name: group })).toHaveCount(0, { timeout: 20_000 });
  await page.getByRole("button", { name: "Turnout notes for Sample Tuff" }).click();
  await dlg.getByLabel("Kicks other horses").uncheck();
  await dlg.getByRole("button", { name: "Save notes" }).click();
  await expect(dlg).toBeHidden({ timeout: 20_000 });
});

test("shifts and hours: add a shift for me, it shows this week, hours CSV downloads", async ({ page }) => {
  await signInReal(page, base());
  await page.goto("/barn/team?tab=shifts");
  await page.getByLabel("Starts").fill("08:00");
  await page.getByLabel("Ends").fill("12:00");
  await page.getByRole("checkbox", { name: /\(you\)/ }).check();
  await page.getByRole("button", { name: "Add shift" }).click();
  await expect(page.getByText("Shift added.")).toBeVisible({ timeout: 20_000 });
  await page.reload();
  await expect(page.getByRole("list", { name: "Shifts this week" })).toContainText("8:00 AM to 12:00 PM");
  await page.screenshot({ path: test.info().outputPath("shifts.png"), fullPage: true });
  await page.goto("/barn/team?tab=hours");
  await expect(page.getByRole("table", { name: "Hours this week" })).toBeVisible();
  const csv = await page.getByRole("link", { name: "Download the hours (CSV)" }).getAttribute("href");
  const res = await page.request.get(csv!);
  expect(res.status()).toBe(200);
  expect(await res.text()).toContain("Person,");
});
