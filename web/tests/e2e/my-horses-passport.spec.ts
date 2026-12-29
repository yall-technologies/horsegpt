import { test, expect, type Page } from "@playwright/test";
import { photo } from "./horse-photo";
import { checkA11y, pageAlert, signUpMember, sql } from "./helpers";

// Horse passport: height, marks on an ID photo, papers, and finding a horse by its chip.
test.setTimeout(150_000);
const shot = (page: Page, name: string) => page.screenshot({ path: test.info().outputPath(`${name}.png`), fullPage: true });
const open = (page: Page, path: string) => page.goto(path, { waitUntil: "networkidle" });

test("fill the passport, then another member finds the horse by its chip", async ({ browser }) => {
  const use = test.info().project.use;
  const page = await (await browser.newContext(use)).newPage();
  const email = await signUpMember(page, "passport");
  const [{ id: me }] = await sql<{ id: string }>(`select id from auth.users where email = $1`, [email]);
  const chip = `985${Date.now()}${Math.floor(Math.random() * 90 + 10)}`;
  const [{ id }] = await sql<{ id: string }>(`insert into horsegpt.animals (owner_id, name, barn_name, breed, sex, color) values ($1, 'Sample Copper Reed', 'Dusty', 'Quarter Horse', 'mare', 'Bay') returning id`, [me]);
  await sql(`insert into horsegpt_lockbox.animal_identifiers (animal_id, kind, value) values ($1, 'microchip', $2)`, [id, chip]);
  await sql(`insert into horsegpt.care_records (animal_id, area_code, kind, occurred_on, expires_on, details, created_by) values ($1, 'travel', 'coggins', current_date - 300, (now() at time zone 'America/Chicago')::date + 10, '{"result":"Negative"}', $2)`, [id, me]);

  await open(page, `/horses/a-${id}/edit`);
  await page.getByLabel("Kind of animal").selectOption("mule");
  await page.getByRole("button", { name: "Save changes" }).click();
  await expect(page.getByText("Saved. Your changes show below.")).toBeVisible({ timeout: 20_000 });
  await open(page, `/horses/a-${id}?tab=photos`);
  await page.getByTestId("gallery-input").setInputFiles([await photo(page, "tan")]);
  await expect(page.getByText("Photo added.")).toBeVisible({ timeout: 20_000 });
  await page.getByRole("link", { name: "Passport" }).click();
  await expect(page.getByTestId("passport")).toContainText("Mule");
  await page.waitForLoadState("networkidle");
  await expect(page.getByTestId("paper-states")).toContainText("Runs out in 10 days");
  await expect(page.getByTestId("paper-states")).toContainText("Missing");
  await expect(page.getByTestId("passport")).toContainText(chip);

  await page.getByRole("textbox", { name: /^Height/ }).fill("15.7");
  await page.getByRole("button", { name: "Save height" }).click();
  await expect(pageAlert(page)).toContainText("0 to 3");
  await page.getByRole("textbox", { name: /^Height/ }).fill("15.2");
  await page.getByRole("button", { name: "Save height" }).click();
  await expect(page.getByTestId("passport")).toContainText("15.2 hh", { timeout: 20_000 });

  const editor = page.getByTestId("id-photo-editor");
  await editor.getByAltText("Photo 1 of Dusty").click();
  await editor.getByTestId("marked-photo").click({ position: { x: 60, y: 60 } });
  await editor.getByLabel("Mark 1", { exact: true }).selectOption("Scar");
  await editor.getByLabel("Note 1").fill("old wire cut");
  await editor.getByRole("button", { name: "Add a mark" }).click();
  await editor.getByLabel("Mark 2", { exact: true }).selectOption("Brand");
  await checkA11y(page, "horse-passport");
  await editor.getByRole("button", { name: "Save ID photo" }).click();
  await expect(page.getByText("ID photo saved.")).toBeVisible({ timeout: 20_000 });
  await expect(page.getByTestId("passport")).toContainText("Scar: old wire cut");
  await shot(page, "horse-passport");

  // Another member sees the passport without the chip or papers, and the chip opens the tag only once there is one.
  const other = await (await browser.newContext(use)).newPage();
  await signUpMember(other, "chipfinder");
  await open(other, `/horses/a-${id}/passport`);
  await expect(other.getByTestId("passport")).toContainText("15.2 hh");
  await expect(other.getByTestId("passport")).not.toContainText(chip);
  await expect(other.getByTestId("paper-states")).toHaveCount(0);
  await open(other, "/horses/missing");
  await other.getByLabel(/Type the chip number/).fill(chip);
  await other.getByRole("button", { name: "Find the owner" }).click();
  await expect(pageAlert(other)).toContainText("No horse with a tag switched on");
  await sql(`insert into horsegpt.horse_tags (animal_id, saved_by) values ($1, $2)`, [id, me]);
  await other.getByLabel(/Type the chip number/).fill(chip);
  await other.getByRole("button", { name: "Find the owner" }).click();
  await expect(other.getByRole("heading", { name: "Leave the owner a note" })).toBeVisible({ timeout: 20_000 });
});
