import { expect, test } from "@playwright/test";
import { checkA11y, sql } from "./helpers";
import { member } from "./w2c-member";

// One record's whole life: written with a spot on the horse and kept private, found, fixed, given photos, taken off and put back.
const HORSE = "Sample Pepper";
// Two small plain pictures in two colors: the same picture twice counts as one.
const DAY_1 = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAABAAAAAQCAIAAACQkWg2AAAAFklEQVR42mNY5WZDEmIY1TCqYfhqAADr9SwQbuqpkwAAAABJRU5ErkJggg==", "base64");
const DAY_9 = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAABAAAAAQCAIAAACQkWg2AAAAFklEQVR42mPYN62CJMQwqmFUw/DVAADSUMwQ1jskhgAAAABJRU5ErkJggg==", "base64");

test("a record: add with a spot, search, fix, photos side by side, history, take off and put back", async ({ page }) => {
  const id = (await member(page, "hhrec", { horses: [HORSE] }))[HORSE];
  await page.goto(`/care/${id}?tab=vet`);
  await page.getByRole("button", { name: "Add a record" }).first().click();
  const add = page.getByRole("dialog");
  await add.getByLabel("What happened").selectOption("injury");
  await add.getByLabel("Knee").check();
  await add.getByLabel("Notes").fill("Scrape from the gate");
  await expect(add.getByText(/If the horse is sold, the new owner sees it too/)).toBeVisible();
  await add.getByLabel(/Keep this one to myself/).check();
  await checkA11y(page, "add an injury");
  await add.getByRole("button", { name: "Save record" }).click();
  await expect(page.getByText(/^Saved: Injury/)).toBeVisible();
  const [row] = await sql<{ id: string; only_me: boolean; spots: string }>("select id, only_me, details ->> 'spots' spots from horsegpt.care_records where animal_id = $1", [id]);
  expect([row.only_me, row.spots]).toEqual([true, '["knee"]']);

  // Found by a word in its notes, and by nothing else.
  await page.goto(`/care/${id}?tab=vaccines`);
  await page.getByLabel("Search all records").fill("gate knee");
  await page.getByRole("button", { name: "Search", exact: true }).click();
  const record = page.locator(`#record-${row.id}`);
  await expect(record).toContainText("Scrape from the gate");
  await expect(record).toContainText("Only you");
  await page.getByLabel("Search all records").fill("colic");
  await page.getByRole("button", { name: "Search", exact: true }).click();
  await expect(page.getByRole("heading", { name: "No record matches" })).toBeVisible();

  // Fixed, and what it said before is kept.
  await page.goto(`/care/${id}?tab=vet`);
  await record.getByRole("button", { name: /^Change/ }).click();
  const menu = page.getByRole("dialog");
  await menu.getByLabel("Title").fill("Gate scrape");
  await menu.getByRole("button", { name: "Save the change" }).click();
  await expect(menu.getByText("Changed. What it said before is under History.")).toBeVisible();
  await menu.getByRole("button", { name: "Photos" }).click();
  await menu.locator('input[type="file"]').setInputFiles([{ name: "day-1.png", mimeType: "image/png", buffer: DAY_1 }, { name: "day-9.png", mimeType: "image/png", buffer: DAY_9 }]);
  await expect(menu.getByText("2 photos are on the record.")).toBeVisible();
  await menu.getByRole("button", { name: "History" }).click();
  await expect(menu.getByText(/Title:.*became\s+Gate scrape/)).toBeVisible();
  await checkA11y(page, "record history");
  await page.keyboard.press("Escape");

  await page.goto(`/care/${id}/injuries`);
  await expect(page.getByRole("heading", { name: "Side by side" })).toBeVisible();
  await page.getByRole("link", { name: /^Knee/ }).click();
  await expect(page.getByRole("heading", { name: "Records for knee" })).toBeVisible();
  await checkA11y(page, "injuries");

  // Off by mistake, then back with everything on it.
  await record.getByRole("button", { name: /^Change/ }).click();
  await menu.getByRole("button", { name: "Take off" }).click();
  await menu.getByLabel(/^Why/).fill("Wrong horse");
  await menu.getByRole("button", { name: "Take it off" }).click();
  await expect(record).toHaveCount(0);
  await page.goto(`/care/${id}/changes`);
  await expect(page.getByText(/Why: Wrong horse/)).toBeVisible();
  await checkA11y(page, "taken-off records");
  await page.getByRole("button", { name: /^Put it back/ }).click();
  await expect(page.getByRole("heading", { name: "Nothing has been taken off" })).toBeVisible();
  await page.goto(`/care/${id}?tab=vet`);
  await expect(record).toContainText("Gate scrape");
});
