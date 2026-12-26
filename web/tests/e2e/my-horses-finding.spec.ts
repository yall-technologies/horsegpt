import { test, expect, type Page } from "@playwright/test";
import { checkA11y, pageAlert, signUpMember, sql } from "./helpers";

// Adding many horses, stars that follow the account, groups, moving several horses, saved searches.
test.setTimeout(150_000);
const shot = (page: Page, name: string) => page.screenshot({ path: test.info().outputPath(`${name}.png`), fullPage: true });
const open = (page: Page, path: string) => page.goto(path, { waitUntil: "networkidle" });

test("add many, star, group, move and save a search", async ({ browser }) => {
  const use = test.info().project.use;
  const page = await (await browser.newContext(use)).newPage();
  const email = await signUpMember(page, "finding");
  const [{ id: me }] = await sql<{ id: string }>(`select id from auth.users where email = $1`, [email]);

  await open(page, "/horses");
  await page.getByRole("link", { name: "Add many horses" }).click();
  await page.waitForLoadState("networkidle");
  const box = page.getByLabel(/One horse on each line/);
  await box.fill("Sample Copper Reed, Dusty, qh, mare, Bay, 2019\nSample Noble Grove, Bear, qh, gelding, Sorrel, 19");
  await page.getByRole("button", { name: "Add these horses" }).click();
  await expect(page.getByTestId("many-problems")).toContainText("Line 2");
  expect((await sql(`select 1 from horsegpt.animals where owner_id = $1`, [me])).length).toBe(0);
  await checkA11y(page, "horses-many");
  await shot(page, "horses-many");
  await expect(box).toHaveValue(/Sample Noble Grove/);
  await box.fill("Sample Copper Reed, Dusty, qh, mare, Bay, 2019\nSample Noble Grove, Bear, qh, gelding, Sorrel, 2015\nSample Third");
  await page.getByRole("button", { name: "Add these horses" }).click();
  await expect(page.getByText("3 horses added.")).toBeVisible({ timeout: 20_000 });

  // A star made here shows on another phone, and puts the horse first where a horse is picked.
  await open(page, "/horses");
  await page.getByRole("button", { name: "Star Sample Third" }).click();
  await expect(page.getByRole("button", { name: "Unstar Sample Third" }).first()).toBeVisible();
  await expect.poll(async () => (await sql(`select 1 from horsegpt.horse_list_items i join horsegpt.horse_lists l on l.id = i.list_id where l.user_id = $1`, [me])).length).toBe(1);
  await page.evaluate(() => localStorage.clear());
  await open(page, "/horses");
  await expect(page.getByRole("region", { name: "Starred horses" })).toContainText("Sample Third");
  await open(page, "/ride/log");
  await expect(page.locator("select optgroup[label='Starred'] option").first()).toHaveText("Sample Third");

  // A group, then two horses to two places at once.
  await open(page, "/horses/manage");
  await page.getByRole("checkbox", { name: /Dusty/ }).check();
  await page.getByRole("checkbox", { name: /Bear/ }).check();
  await page.getByLabel("Name for the new group").fill("Sample string");
  await page.getByRole("button", { name: "Put 2 in the group" }).click();
  await expect(page.getByText("2 horses in the group.")).toBeVisible({ timeout: 20_000 });
  await page.getByLabel("Where Dusty lives").fill("Sample Barn");
  await page.getByLabel("Where Bear lives").fill("Sample Pasture");
  await checkA11y(page, "horses-manage");
  await shot(page, "horses-manage");
  await page.getByRole("button", { name: "Save 2 new places" }).click();
  await expect(page.getByText("2 horses moved.")).toBeVisible({ timeout: 20_000 });
  const places = await sql<{ p: string }>(`select lives_at_text as p from horsegpt.animals where owner_id = $1 and lives_at_text is not null order by 1`, [me]);
  expect(places.map((x) => x.p)).toEqual(["Sample Barn", "Sample Pasture"]);
  await open(page, "/horses");
  await page.getByRole("button", { name: "Sample string" }).click();
  await expect(page.getByRole("link", { name: /Sample Third/ })).toHaveCount(0);
  await expect(page.getByRole("link", { name: /Sample Copper Reed/ })).toBeVisible();
  await checkA11y(page, "horses-group");
  await shot(page, "horses-group");

  // A saved search comes back in one tap, and can't be saved twice.
  await open(page, "/horses?q=Dusty");
  await page.getByRole("button", { name: "Save this search" }).click();
  await expect(page.getByText(/You saved this search|Search saved/)).toBeVisible({ timeout: 20_000 });
  await open(page, "/horses");
  await page.getByRole("link", { name: "Dusty", exact: true }).click();
  await expect(page).toHaveURL(/q=Dusty/);
  await open(page, "/horses");
  await page.getByRole("button", { name: "Remove the search Dusty" }).click();
  await page.getByRole("button", { name: "Remove the search Dusty" }).click();
  await expect(page.getByRole("link", { name: "Dusty", exact: true })).toHaveCount(0, { timeout: 20_000 });
  await expect(pageAlert(page)).toHaveCount(0);
});
