import { expect, test } from "@playwright/test";
import { checkA11y, sql } from "./helpers";
import { member } from "./w2c-member";

// Somebody asks to see a horse's records, the owner says yes for a while, and Admin changes what the screens go by.
const HORSE = "Sample Pepper";

test("an ask: sent from the horse's page, answered by the owner, and the records open", async ({ page, browser }) => {
  const id = (await member(page, "hhown", { horses: [HORSE] }))[HORSE];
  await sql("update horsegpt.animals set visibility = 'members' where id = $1", [id]);
  await sql("insert into horsegpt.care_records (animal_id, area_code, kind, occurred_on, title) values ($1, 'health', 'vet_visit', current_date, 'Sample checkup')", [id]);
  const other = await (await browser.newContext()).newPage();
  await member(other, "hhask");
  await other.goto(`/horses/a-${id}?tab=health`);
  await expect(other.getByRole("heading", { name: "Health records are private" })).toBeVisible();
  await expect(other.getByText("Sample checkup")).toHaveCount(0);
  await other.getByLabel("I'm thinking of buying this horse").check();
  await checkA11y(other, "ask form");
  await other.getByRole("button", { name: "Ask the owner" }).click();
  await expect(other.getByText("Waiting for an answer")).toBeVisible();

  await page.goto("/health");
  await page.getByRole("link", { name: /^Answer/ }).click();
  await expect(page.getByText(/Thinking of buying/)).toBeVisible();
  await checkA11y(page, "asks");
  await page.getByRole("button", { name: "Yes, let them see" }).click();
  await expect(page.getByText("You said yes")).toBeVisible();

  await other.goto("/health/asks");
  await expect(other.getByText("The owner said yes")).toBeVisible();
  await other.getByRole("link", { name: new RegExp(HORSE) }).click();
  await expect(other.getByText("Sample checkup").first()).toBeVisible();
  await other.context().close();
});

test("Admin changes a line of the health lists, and a member's screen follows", async ({ page }) => {
  await member(page, "hhadm", { horses: [HORSE], admin: true });
  const label = `Sample shot ${Date.now()}`;
  try {
    await page.goto("/admin/health-lists?list=vaccine");
    await checkA11y(page, "health lists");
    await page.getByRole("button", { name: "Add a line" }).click();
    const dlg = page.getByRole("dialog");
    await dlg.getByLabel("Name", { exact: true }).fill(label);
    await dlg.getByLabel("Months to the next one").fill("6");
    await dlg.getByRole("button", { name: "Save" }).click();
    await expect(dlg.getByText(`Saved: ${label}.`)).toBeVisible();
    await page.goto("/health/shots");
    await page.getByRole("button", { name: "Log a shot, count or test" }).first().click();
    await expect(page.getByRole("dialog").getByLabel(label)).toBeVisible();
  } finally {
    await sql("delete from horsegpt.health_lists where label = $1", [label]);
  }
});

test("a member who isn't an admin can't open the health lists", async ({ page }) => {
  await member(page, "hhnot");
  await page.goto("/admin/health-lists");
  await expect(page.getByRole("heading", { name: "Page not found" })).toBeVisible();
});
