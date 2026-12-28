import { test, expect, type Page } from "@playwright/test";
import { checkA11y, pageAlert, signUpMember, sql } from "./helpers";

// The weekly summary, two saves of one horse at once, and a name handed to Add a horse.
test.setTimeout(100_000);
test.use({ actionTimeout: 15_000 });
const open = (page: Page, path: string) => page.goto(path, { waitUntil: "networkidle" });

async function member(page: Page, tag: string) {
  const email = await signUpMember(page, tag);
  const [{ id }] = await sql<{ id: string }>(`select id from auth.users where email = $1`, [email]);
  return id;
}

async function horse(owner: string, name: string) {
  const [{ id }] = await sql<{ id: string }>(`insert into horsegpt.animals (owner_id, name, visibility) values ($1, $2, 'members') returning id`, [owner, name]);
  return id;
}

test("the week shows what happened and what is due, and counts the quiet horse", async ({ page }) => {
  const me = await member(page, "week");
  const id = await horse(me, "Sample Dusty Echo");
  await horse(me, "Sample Quiet One");
  await sql(`update horsegpt.animals set foaled_on = ((now() at time zone 'America/Chicago')::date + 4 - interval '5 years')::date where id = $1`, [id]);
  await sql(`insert into horsegpt.horse_milestones (animal_id, happened_on, kind, title, created_by) values ($1, (now() at time zone 'America/Chicago')::date, 'Other', 'Sample first ribbon', $2)`, [id, me]);
  await sql(`insert into horsegpt.care_records (animal_id, area_code, kind, occurred_on, title, next_due_on, created_by) values ($1, 'travel', 'coggins', (now() at time zone 'America/Chicago')::date - 100, 'Sample farrier visit', (now() at time zone 'America/Chicago')::date + 3, $2)`, [id, me]);

  await open(page, "/horses");
  await page.getByRole("link", { name: "Your horses this week" }).click();
  const week = page.getByTestId("week-horse");
  await expect(week).toHaveCount(1);
  await expect(week).toContainText("Sample first ribbon");
  await expect(week).toContainText("Care due: Sample farrier visit");
  await expect(week).toContainText("Birthday, turns 5");
  await expect(page.getByText("1 other horse had nothing new.")).toBeVisible();
  await expect(page.getByRole("main").getByRole("link", { name: "Horses you follow" })).toBeVisible();
  await checkA11y(page, "horses-week");
  await page.screenshot({ path: test.info().outputPath("horses-week.png"), fullPage: true });
});

test("a second save over someone's change warns, keeps the typing and then saves", async ({ page }) => {
  const id = await horse(await member(page, "twice"), "Sample Two Pages");
  const edit = `/horses/a-${id}/edit`;
  const other = await page.context().newPage();
  await open(page, edit);
  await open(other, edit);
  const first = page.getByTestId("horse-edit-form");
  const second = other.getByTestId("horse-edit-form");

  await first.getByLabel("Breed", { exact: true }).fill("Quarter Horse");
  await first.getByRole("button", { name: "Save changes" }).click();
  await expect(page).toHaveURL(/msg=edited/);

  await second.getByLabel("Color", { exact: true }).fill("Sorrel");
  await second.getByRole("button", { name: "Save changes" }).click();
  await expect(pageAlert(other)).toContainText("This horse was changed at");
  await expect(second.getByLabel("Color", { exact: true })).toHaveValue("Sorrel");
  await second.getByRole("button", { name: "Save changes" }).click();
  await expect(other).toHaveURL(/msg=edited/);
  const [row] = await sql<{ color: string }>(`select color from horsegpt.animals where id = $1`, [id]);
  expect(row.color).toBe("Sorrel");

  // The same person saving again from a freshly opened form is not warned.
  await open(page, edit);
  await first.getByLabel("Color", { exact: true }).fill("Bay");
  await first.getByRole("button", { name: "Save changes" }).click();
  await expect(page).toHaveURL(/msg=edited/);
});

test("Add a horse takes a name from the address and offers the papers photo", async ({ page }) => {
  await member(page, "prefill");
  await open(page, "/horses/new?name=Sample%20From%20Link");
  await expect(page.getByTestId("add-horse-form").getByLabel(/^Registered or show name/)).toHaveValue("Sample From Link");
  await expect(page.getByRole("link", { name: "Take a photo of its papers" })).toHaveAttribute("href", "/chat?attach=1");
});
