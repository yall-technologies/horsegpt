import { expect, test } from "@playwright/test";
import { checkA11y, sql } from "./helpers";
import { decide, fits, formWith, goAdmin, HELPER, ON_ADMIN_SITE, openAdminAs, OWNER, runJob, staffGoHome, WHY } from "./admin-people";

test.use(ON_ADMIN_SITE);
test.afterAll(staffGoHome);

const HOUR = "evening_report_hour";

test("a late letter raises an alert that staff mark as seen, and the evening report lists it", async ({ browser }) => {
  const email = "watch.letter@example.test";
  const [before] = await sql<{ value: unknown }>("select value from horsegpt.system_settings where key = $1", [HOUR]);
  await sql(`insert into horsegpt.legal_requests (kind, email, payload, created_at) values ('privacy', $1, '{}', now() - interval '3 days')`, [email]);
  await sql("delete from horsegpt.admin_alerts where period_key like 'legal_late%'");
  await sql("update horsegpt.system_settings set value = '0' where key = $1", [HOUR]);
  try {
    const page = await openAdminAs(browser, HELPER, "/admin/alerts");
    await runJob("svc_watch");
    await page.reload();
    const alerts = page.getByRole("region", { name: "Alerts", exact: true });
    const mine = alerts.getByRole("listitem").filter({ hasText: /legal/i }).first();
    await expect(mine).toContainText("Not seen yet");
    await checkA11y(page, "alerts");
    await fits(page);
    await mine.getByRole("button", { name: /^Seen: / }).click();
    await expect(alerts.getByRole("listitem").filter({ hasText: /legal/i }).first()).toContainText("Marked seen");
    await page.getByRole("region", { name: "Right now", exact: true }).getByRole("link", { name: /^Change the limit: .*legal/i }).click();
    await expect(page.getByRole("region", { name: "Change it now", exact: true })).toBeVisible();

    await goAdmin(page, "/admin/evening");
    await expect(page.getByRole("heading", { name: /^Report for / })).toBeVisible();
    await expect(page.getByRole("region", { name: "Waiting that evening", exact: true })).toBeVisible();
    await checkA11y(page, "the evening report");
    await fits(page);
  } finally {
    await sql("update horsegpt.system_settings set value = $2::jsonb where key = $1", [HOUR, JSON.stringify(before.value)]);
    await sql("delete from horsegpt.legal_requests where email = $1", [email]);
  }
});

test("staff stop one data source and start it again", async ({ browser }) => {
  const page = await openAdminAs(browser, HELPER, "/admin/sources");
  const card = page.getByRole("region", { name: "Automatic pullers", exact: true }).getByRole("listitem")
    .filter({ has: page.getByText("Running", { exact: true }) }).first();
  const name = await card.getByRole("heading").innerText();
  const same = page.getByRole("listitem").filter({ has: page.getByRole("heading", { name, exact: true }) }).first();
  await checkA11y(page, "data sources");
  await fits(page);
  await same.getByText(`Change ${name}`, { exact: true }).click();
  await decide(formWith(same, "Stop", "Tap again to stop"), "Stop", "Tap again to stop");
  await expect(same.getByText("Stopped", { exact: true })).toBeVisible();
  await expect(same.getByRole("button", { name: "Start", exact: true })).toBeVisible();
  await decide(formWith(same, "Start"), "Start");
  await expect(same.getByText("Running", { exact: true })).toBeVisible();
});

test("the history is searched by words, person and kind; only the Owner saves it as a file", async ({ browser }) => {
  const word = `quibble${Math.random().toString(36).slice(2, 8)}`;
  const helper = await openAdminAs(browser, HELPER, "/admin/words");
  try {
    const add = formWith(helper, "Stop the post");
    await add.getByLabel("Word or short phrase").fill(word);
    await decide(add, "Flag it for staff");
    await expect(helper.getByRole("listitem").filter({ hasText: word })).toBeVisible();
    await goAdmin(helper, "/admin/audit");
    await expect(helper.getByRole("button", { name: "Save as a file" })).toHaveCount(0);

    const page = await openAdminAs(browser, OWNER, "/admin/audit");
    await page.getByLabel("Search words").fill(word);
    await page.getByLabel("Who did it").selectOption({ label: "Harper Helper" });
    await page.getByLabel("Kind of action").selectOption({ label: "Word list" });
    await page.getByRole("button", { name: "Search", exact: true }).click();
    const found = page.getByRole("listitem").filter({ hasText: "Set words to be flagged" });
    await expect(found).toHaveCount(1);
    await expect(found).toContainText("by Harper Helper");
    await expect(found).toContainText(WHY);
    await checkA11y(page, "the history");
    await fits(page);

    const today = new Date().toLocaleDateString("sv-SE", { timeZone: "America/Chicago" });
    const file = page.locator('form[action="/api/admin/history"]');
    await file.getByLabel("From day").fill(today);
    await file.getByLabel("To day").fill(today);
    await file.getByLabel(/^Reason/).fill(WHY);
    const [saved] = await Promise.all([page.waitForEvent("download"), file.getByRole("button", { name: "Save as a file" }).click()]);
    const lines = await (await saved.createReadStream()).toArray();
    expect(Buffer.concat(lines).toString()).toContain(word);
    await goAdmin(page, "/admin/audit?kind=history.");
    await expect(page.getByText("Saved the history as a file").first()).toBeVisible();
  } finally { await sql("delete from horsegpt.word_list where words = $1", [word]); }
});
