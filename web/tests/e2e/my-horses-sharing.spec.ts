import { test, expect, type Page } from "@playwright/test";
import { checkA11y, pageAlert, signUpMember, sql } from "./helpers";

// Horse cards by link, people with no account, followers, visits, news, full record and bill of sale.
test.setTimeout(100_000);
test.use({ actionTimeout: 15_000 });
const shot = (page: Page, name: string) => page.screenshot({ path: test.info().outputPath(`${name}.png`), fullPage: true });
const open = (page: Page, path: string) => page.goto(path, { waitUntil: "networkidle" });

test("share a card, read it signed out, close it, and see who follows", async ({ browser }) => {
  const use = test.info().project.use;
  const page = await (await browser.newContext(use)).newPage();
  const email = await signUpMember(page, "sharing");
  const [{ id: me }] = await sql<{ id: string }>(`select id from auth.users where email = $1`, [email]);
  const [{ id }] = await sql<{ id: string }>(`insert into horsegpt.animals (owner_id, name, barn_name, breed, sex, color, sire, dam, visibility) values ($1, 'Sample Card Echo', 'Cardy', 'Quarter Horse', 'mare', 'Bay', 'Sample Card Sire', 'Sample Card Dam', 'members') returning id`, [me]);
  await sql(`insert into horsegpt_lockbox.emergency_contacts (user_id, name, phone, relation) values ($1, 'Sample Aunt', '8015550111', 'aunt')`, [me]);
  await sql(`insert into horsegpt.animal_ties (animal_id, party_name, role, permission, status, created_by) values ($1, 'Sample Uncle', 'other', 'view', 'active', $2)`, [id, me]);

  await open(page, `/horses/a-${id}`);
  await page.getByText("More for this horse").click();
  await page.getByRole("link", { name: "Share a card by link" }).click();
  await expect(page.getByText("No open cards.")).toBeVisible();
  await page.waitForLoadState("networkidle");
  await page.getByRole("button", { name: "Make the card" }).click();
  await expect(pageAlert(page)).toContainText("Type who the card is for.");
  await page.getByLabel("Who is it for?").fill("The hauler");
  await page.getByLabel("Sire and dam").check();
  await page.getByLabel(/Sample Aunt/).check();
  await page.getByLabel(/^Note/).fill("Loads best from the left");
  await page.getByRole("button", { name: "Make the card" }).click();
  await expect(page.getByTestId("cards")).toContainText("The hauler", { timeout: 20_000 });
  await checkA11y(page, "horse-cards");
  await shot(page, "horse-cards");
  const link = await page.getByLabel("Link for The hauler").inputValue();
  expect(link).toMatch(/\/card\/[A-Za-z0-9_-]{20,40}$/);

  // Nobody signed in: the card opens with what was ticked and nothing else.
  const visitor = await (await browser.newContext({ ...use, storageState: undefined })).newPage();
  await open(visitor, new URL(link).pathname);
  await expect(visitor.getByRole("heading", { name: "Cardy" })).toBeVisible();
  await expect(visitor.getByText("By Sample Card Sire, out of Sample Card Dam")).toBeVisible();
  await expect(visitor.getByRole("link", { name: /Sample Aunt/ })).toHaveAttribute("href", "tel:8015550111");
  await expect(visitor.getByRole("heading", { name: "Results" })).toHaveCount(0);
  await expect(visitor.locator('meta[property="og:title"]')).toHaveAttribute("content", "Cardy");
  await checkA11y(visitor, "horse-card");
  await shot(visitor, "horse-card");

  await page.getByRole("button", { name: "Close the card for The hauler" }).click();
  await expect(page.getByText("Closed. The link doesn't open any more.")).toBeVisible({ timeout: 20_000 });
  await open(visitor, new URL(link).pathname);
  await expect(visitor.getByRole("heading", { name: "This card is closed" })).toBeVisible();

  // Another member follows and visits; the owner sees both and can take the follower off.
  const fan = await (await browser.newContext(use)).newPage();
  await signUpMember(fan, "cardfan");
  await open(fan, `/horses/a-${id}`);
  await fan.getByRole("button", { name: /^Follow/ }).click();
  await expect(fan.getByRole("button", { name: /Following|Unfollow/ })).toBeVisible({ timeout: 20_000 });
  await sql(`insert into horsegpt.horse_milestones (animal_id, happened_on, kind, title, created_by) values ($1, current_date, 'Win', 'Sample first win', $2)`, [id, me]);
  await open(fan, "/horses/following");
  await expect(fan.getByTestId("horse-news")).toContainText("Sample first win");
  await shot(fan, "horse-news");
  await open(page, `/horses/a-${id}/audience`);
  await expect(page.getByTestId("visits")).not.toHaveText("0");
  await page.getByTestId("followers").getByRole("button").click();
  await page.getByTestId("followers").getByRole("button").click();
  await expect(page.getByText("Nobody follows this horse yet.")).toBeVisible({ timeout: 20_000 });
  await checkA11y(page, "horse-audience");

  await open(page, `/horses/a-${id}/people`);
  await page.getByLabel("Phone").fill("8015550122");
  await page.getByRole("button", { name: "Save how to reach Sample Uncle" }).click();
  await expect(page.getByRole("link", { name: "Call 8015550122" })).toBeVisible({ timeout: 20_000 });

  await open(page, `/horses/a-${id}/record`);
  await expect(page.getByTestId("full-record")).toContainText("Sample first win");
  await checkA11y(page, "horse-record");
  await shot(page, "horse-record");
  const file = await page.request.get(`/horses/a-${id}/record/download`);
  expect(file.headers()["content-disposition"]).toContain("Sample-Card-Echo-record.csv");
  expect(await file.text()).toContain("Sample first win");

  await open(page, `/horses/a-${id}/people/sell/paper`);
  await expect(page.getByTestId("bill-of-sale")).toContainText("Sample Card Echo");
  await checkA11y(page, "bill-of-sale");
  await shot(page, "bill-of-sale");
});
