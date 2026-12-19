import { test, expect } from "@playwright/test";
import { checkA11y, signUpMember, sql } from "./helpers";
import { seedMember } from "./seed-member";

// My Horses W7 on the real database: the owner of a made-up "TEST" horse gives a made-up member farrier access by
// @name, lends the horse's card as a link with a note, opens it (logged), then ends it and the link says so.
test("give access and lend the horse's card", async ({ page }) => {
  const farrier = await seedMember("Farrier");
  const email = await signUpMember(page, "access");
  const [h] = await sql<{ id: string }>(
    `insert into horsegpt.animals (owner_id, name) select id, 'TEST Lend Mare' from auth.users where email = $1 returning id`, [email]);
  await page.goto(`/horses/a-${h.id}/share`);

  const give = page.getByRole("region", { name: "Give a member access" });
  await give.getByLabel("Their @name").fill(`@${farrier.handle}`);
  await give.getByRole("radio", { name: /^Farrier/ }).check();
  await give.getByRole("button", { name: "Give access" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Access given" })).toBeVisible();
  await expect(page.getByRole("list", { name: "People with access" }).getByText("Can view")).toBeVisible();

  const lend = page.getByRole("region", { name: "Lend the horse’s card" });
  await lend.getByLabel("Who it’s for").fill("Hauler");
  await lend.getByLabel("A note for them").check();
  await lend.getByLabel("Note (if ticked)").fill("Loads on the left.");
  await lend.getByRole("button", { name: "Lend card" }).click();
  const link = await page.getByLabel("Card link").inputValue();
  expect(link).toMatch(/\/horse\/card\/[0-9a-f]{36}$/);
  await checkA11y(page, "share-and-lend");

  await page.goto(new URL(link).pathname);
  await expect(page.getByRole("heading", { name: "TEST Lend Mare" })).toBeVisible();
  await expect(page.getByText("Loads on the left.")).toBeVisible();
  await checkA11y(page, "lent-card");

  await page.goto(`/horses/a-${h.id}/share`);
  const cards = page.getByRole("list", { name: "Lent cards" });
  await expect(cards.getByText(/opened 1 time/)).toBeVisible();
  await cards.getByRole("button", { name: "End now" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Card ended" })).toBeVisible();
  await page.goto(new URL(link).pathname);
  await expect(page.getByRole("heading", { name: "This card has ended" })).toBeVisible();
});
