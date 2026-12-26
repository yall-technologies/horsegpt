import { expect, test } from "@playwright/test";
import { checkA11y, sql } from "./helpers";
import { member } from "./w2c-member";

// A report sent to somebody with no account: they read it and write back, the owner keeps the note, then ends the link.
const HORSE = "Sample Pepper";

test("a shared report: the vet opens it, writes back, the owner keeps the note and takes the link back", async ({ page, browser }) => {
  const id = (await member(page, "hhlink", { horses: [HORSE] }))[HORSE];
  await sql("insert into horsegpt.care_records (animal_id, area_code, kind, occurred_on, title, details) values ($1, 'health', 'vet_visit', current_date, 'Sample checkup', '{\"findings\":\"Sound at the trot\"}')", [id]);
  await sql("insert into horsegpt.care_records (animal_id, area_code, kind, occurred_on, title, only_me) values ($1, 'health', 'injury', current_date, 'Private scrape', true)", [id]);
  await page.goto(`/care/${id}/report`);
  await page.getByLabel(/Who it's for/).fill("Sample clinic");
  await page.getByRole("button", { name: "Make a link" }).click();
  await expect(page.getByText(/^The link is ready/)).toBeVisible();
  await checkA11y(page, "link ready");
  const url = await page.getByLabel("Your link").inputValue();

  const visitor = await (await browser.newContext()).newPage();
  const here = new URL(new URL(url).pathname, page.url()).href;
  await visitor.goto(here);
  await expect(visitor.getByText("Sample checkup").first()).toBeVisible();
  await expect(visitor.getByText("Private scrape")).toHaveCount(0);
  await checkA11y(visitor, "shared report");
  await visitor.getByLabel("Your name").fill("Dr. Sample");
  await visitor.getByLabel("Your note").fill("Recheck in two weeks");
  await visitor.getByRole("button", { name: "Send the note" }).click();
  await expect(visitor.getByRole("heading", { level: 1 })).toBeVisible();

  await page.goto("/health");
  await expect(page.getByText(`A note came back about ${HORSE}`)).toBeVisible();
  await page.getByRole("link", { name: /^Read it/ }).click();
  await expect(page.getByText("Recheck in two weeks")).toBeVisible();
  await expect(page.getByText(/^Opened/)).toBeVisible();
  await page.getByRole("button", { name: "Put it on the horse" }).click();
  await expect(page.getByRole("link", { name: "On the horse's record" })).toBeVisible();
  const kept = await sql<{ kind: string }>("select kind from horsegpt.care_records where animal_id = $1 and details ->> 'findings' = 'Recheck in two weeks'", [id]);
  expect(kept).toEqual([{ kind: "vet_visit" }]);

  await page.getByRole("button", { name: /^Take it back/ }).click();
  await expect(page.getByText("Ended")).toBeVisible();
  const after = await visitor.goto(here);
  expect(after?.status()).toBe(404);
  await expect(visitor.getByText("Sample checkup")).toHaveCount(0);
  await visitor.context().close();
});
