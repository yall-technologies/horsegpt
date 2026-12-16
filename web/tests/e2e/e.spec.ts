import { test, expect, type Page } from "@playwright/test";
import { checkA11y, signUpMember, sql } from "./helpers";

// Group E flows, each on the phone and laptop projects: race picks (no betting), cattle and stock records,
// featured listings (Stripe TEST mode only), and "HorseGPT for your business" enquiries.
// Needs the backend migrations and 20261216340000_horsegpt_racing_cattle_ads.sql in the test database.

const uid = async (email: string) => (await sql<{ id: string }>(`select id from auth.users where email = $1`, [email]))[0].id;
const openMenuIfPhone = async (page: Page, href: string) => { await page.goto(href); };

test("race picks: add a race from CSV, pick, change the pick, enter results, see points; no betting", async ({ page }, info) => {
  await signUpMember(page, `racer-${info.project.name}`);
  await openMenuIfPhone(page, "/racing");
  await expect(page.getByText("HorseGPT doesn’t take bets.")).toBeVisible();
  await expect(page.getByRole("link", { name: /bet|sportsbook|wager/i })).toHaveCount(0);
  await checkA11y(page, "racing-empty");
  await page.getByRole("link", { name: "Add a race" }).first().click();
  const track = `Sample Downs ${Date.now() % 100000}`;
  await page.getByLabel("Track").fill(track);
  await page.getByLabel("Race number").fill("4");
  await page.getByLabel("Distance").fill("6 f");
  await page.getByLabel("Horses in the race").fill("1, Sample Dancer, Sample Jockey, Sample Trainer, 5-2\n2, Sample Comet, , , 3/1\n3, Sample Dust, , , 8-1");
  await expect(page.getByText("3 horses read")).toBeVisible();
  await checkA11y(page, "racing-new");
  await page.getByRole("button", { name: "Save race" }).click();
  await expect(page.getByRole("heading", { level: 1, name: `${track}, race 4` })).toBeVisible();
  await expect(page.getByText("Race saved.")).toBeVisible();

  await page.getByLabel("Win", { exact: true }).selectOption({ label: "1 Sample Dancer" });
  await page.getByLabel("Exacta: first").selectOption({ label: "1 Sample Dancer" });
  await page.getByLabel("Exacta: second").selectOption({ label: "2 Sample Comet" });
  await page.getByLabel("Why (optional)").fill("Sharp works");
  await page.getByRole("button", { name: "Save my pick" }).click();
  await expect(page.getByText("Your pick is saved.")).toBeVisible();
  await expect(page.getByText("“Sharp works”")).toBeVisible();
  // Change it (saving again updates the same pick).
  await page.getByLabel("Show", { exact: true }).selectOption({ label: "3 Sample Dust" });
  await page.getByRole("button", { name: "Update my pick" }).click();
  await expect(page.getByText("Members’ picks (1)")).toBeVisible();
  await checkA11y(page, "racing-card");

  await page.getByLabel("Finish for 1 Sample Dancer").fill("1");
  await page.getByLabel("Finish for 2 Sample Comet").fill("2");
  await page.getByLabel("Finish for 3 Sample Dust").fill("3");
  await page.getByRole("button", { name: "Save results" }).click();
  await expect(page.getByText("Results saved.")).toBeVisible();
  await expect(page.getByText("17 points").first()).toBeVisible(); // win 5 + show 2 + exacta 10
  await page.goto("/racing?tab=leaders");
  await expect(page.getByText("You", { exact: true }).first()).toBeVisible();
  await checkA11y(page, "racing-leaders");

  await page.goto("/racing");
  await page.getByRole("link", { name: new RegExp(`${track}, race 4`) }).click();
  await page.getByRole("button", { name: "Delete this race" }).click();
  await expect(page.getByText("The race was deleted.")).toBeVisible();
});

test("cattle and stock: add a steer, log runs with a rest warning, health note, edit, sold, delete", async ({ page }, info) => {
  await signUpMember(page, `roper-${info.project.name}`);
  await page.goto("/stock");
  await checkA11y(page, "stock-empty");
  await page.getByRole("link", { name: "Add an animal" }).first().click();
  await page.getByLabel("Tag or ear tag").fill("A12");
  await page.getByLabel("Used for").selectOption("team_roping");
  await page.getByLabel("Sex").selectOption("steer");
  await page.getByLabel("Color", { exact: true }).fill("Brindle");
  await page.getByRole("button", { name: "Add animal" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Tag A12" })).toBeVisible();
  await page.getByLabel("Runs", { exact: true }).fill("9");
  await page.getByLabel("What (optional)").fill("Practice");
  await page.getByRole("button", { name: "Log use" }).click();
  await expect(page.getByText("Logged 9 runs.")).toBeVisible();
  await expect(page.getByText("9 runs today, over its limit of 8. Give it a rest.")).toBeVisible();
  await checkA11y(page, "stock-use");
  await page.getByRole("link", { name: "Health" }).click();
  await page.getByLabel("Note", { exact: true }).fill("Horn wraps replaced");
  await page.getByRole("button", { name: "Add health note" }).click();
  await expect(page.getByText("Horn wraps replaced")).toBeVisible();
  await page.getByRole("link", { name: "Details" }).click();
  await page.getByLabel("Color", { exact: true }).fill("Red brindle");
  await page.getByRole("button", { name: "Save changes" }).click();
  await expect(page.getByText("Saved A12.")).toBeVisible();
  await page.getByLabel("Status", { exact: true }).selectOption("sold");
  await page.getByRole("button", { name: "Save status" }).click();
  await expect(page.getByText("Status saved.")).toBeVisible();
  await checkA11y(page, "stock-details");
  await page.getByRole("button", { name: "Delete this animal" }).click();
  await expect(page.getByText("Deleted.")).toBeVisible();
});

test("for sale: list a horse, see it in the list, feature it (Stripe test mode, or a plain 'not switched on'), take it down", async ({ page }, info) => {
  const email = await signUpMember(page, `seller-${info.project.name}`);
  await sql(`insert into horsegpt.animals (owner_id, name, barn_name) values ($1, 'SAMPLE SALE HORSE', 'Sample Smoke')`, [await uid(email)]);
  await page.goto("/featured");
  await checkA11y(page, "featured-empty");
  await page.getByLabel("Horse", { exact: true }).selectOption({ label: "Sample Smoke" });
  await page.getByLabel("Listing", { exact: true }).selectOption("for_sale");
  await page.getByRole("button", { name: "Save" }).click();
  await expect(page.getByText("Listed. It shows in the for-sale list now.")).toBeVisible();
  await expect(page.getByText("Sample Smoke").first()).toBeVisible();
  await checkA11y(page, "featured-listed");
  if ((process.env.STRIPE_SECRET_KEY ?? "").startsWith("sk_test_")) {
    await page.getByRole("button", { name: /Feature 7 days/ }).first().click();
    await expect(page).toHaveURL(/checkout\.stripe\.com/, { timeout: 30_000 });
    await page.goto("/featured");
    await expect(page.getByText("Not paid").first()).toBeVisible();
  } else {
    await expect(page.getByText("Payments aren’t switched on yet")).toBeVisible();
    await expect(page.getByRole("button", { name: /Feature 7 days/ }).first()).toBeDisabled();
  }
  await page.getByLabel("Listing", { exact: true }).selectOption("not_for_sale");
  await page.getByRole("button", { name: "Save" }).click();
  await expect(page.getByText("Taken off the for-sale list.")).toBeVisible();
});

test("HorseGPT for your business: send an enquiry, admin sees it and changes its status", async ({ page }, info) => {
  const email = await signUpMember(page, `assoc-${info.project.name}`);
  await page.goto("/business");
  await checkA11y(page, "business");
  const org = `Sample Breed Registry ${Date.now() % 100000}`;
  await page.getByLabel("Name of your group or business").fill(org);
  await page.getByLabel("You are a").selectOption("breed_registry");
  await page.getByLabel("Registry or pedigree lookup").check();
  await page.getByLabel("Tell us what you need").fill("Members want to look up horses and pedigrees from their phones.");
  await page.getByRole("button", { name: "Send enquiry" }).click();
  await expect(page.getByText("Thanks. We got it")).toBeVisible();
  await page.reload();
  await expect(page.getByText(org)).toBeVisible();
  const tickets = await sql<{ n: string }>(`select count(*) n from horsegpt.support_tickets t join auth.users u on u.id = t.user_id where u.email = $1`, [email]);
  expect(Number(tickets[0].n)).toBe(1);

  await sql(`insert into horsegpt.admins (user_id) select id from auth.users where email = $1 on conflict do nothing`, [email]);
  await page.goto("/admin/business");
  await expect(page.getByRole("heading", { name: org })).toBeVisible();
  await checkA11y(page, "admin-business");
  const row = page.getByRole("listitem").filter({ has: page.getByRole("heading", { name: org }) });
  await row.getByLabel("Status", { exact: true }).selectOption("talking");
  await row.getByLabel("Admin note").fill("Called back");
  await row.getByRole("button", { name: "Save" }).click();
  await expect(row.getByText("Saved.")).toBeVisible();
});
