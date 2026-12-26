import { expect, test } from "@playwright/test";
import { checkA11y, sql } from "./helpers";
import { decide, fits, formWith, FRIEND, goAdmin, HELPER, idOf, ON_ADMIN_SITE, openAdminAs, openAs, OWNER, RIDER, staffGoHome } from "./admin-people";

test.use(ON_ADMIN_SITE);
test.afterAll(staffGoHome);

test("the Owner adds a helper with a refund limit and removes them; a helper can only read the list", async ({ browser }) => {
  const friend = await idOf(FRIEND);
  await idOf(HELPER);
  const owner = await openAdminAs(browser, OWNER, "/admin/staff");
  try {
    const add = formWith(owner, "Add to staff");
    await add.getByLabel("Their member number").fill(String(friend.no));
    await add.getByLabel("Refund limit in dollars").fill("25");
    await checkA11y(owner, "the staff list");
    await fits(owner);
    await decide(add, "Add to staff");
    const row = owner.getByRole("listitem").filter({ hasText: "Frankie Friend" }).first();
    await expect(row).toContainText("Up to $25.00");
    await expect(owner.getByRole("listitem").filter({ hasText: "This is you" })).toContainText("Olive Owner");

    const helper = await openAdminAs(browser, HELPER, "/admin/staff");
    await expect(helper.getByText("Only the Owner can change the staff list.")).toBeVisible();
    await expect(helper.getByRole("button", { name: "Add to staff" })).toHaveCount(0);

    await row.getByText("Change or remove Frankie Friend").click();
    await decide(formWith(row, "Remove from staff", "Tap again to remove"), "Remove from staff", "Tap again to remove");
    await expect(row).toHaveCount(0);
  } finally { await sql("delete from horsegpt.admins where user_id = $1", [friend.id]); }
});

test("staff look at an account only with a yes, see no messages, and end the look", async ({ browser }) => {
  const rider = await idOf(RIDER);
  const page = await openAdminAs(browser, HELPER, `/admin/members/${rider.no}`);
  await page.getByRole("link", { name: "Look at this account" }).click();
  const start = formWith(page, "Start the look");
  await expect(start.getByLabel("Member number")).toHaveValue(String(rider.no));
  await checkA11y(page, "before a look");
  await decide(start, "Start the look", undefined, "On the phone today, to check a missing horse");
  await expect(page.getByText(`You are looking at Riley Rider (#${rider.no}). You can’t change anything.`)).toBeVisible();
  const member = await openAs(browser, RIDER, "/notifications");
  await expect(member.getByText("Staff looked at your account").first()).toBeVisible();
  await expect(page.getByText(/^About \d+ minutes left/)).toBeVisible();
  await expect(page.getByRole("heading", { name: "Horses", exact: true })).toBeVisible();
  await expect(page.getByText("SEEDED SAMPLE HORSE").first()).toBeVisible();
  await checkA11y(page, "a look at an account");
  await fits(page);
  const look = page.url();
  await page.getByRole("button", { name: "End this look" }).click();
  await expect(page.getByText(/This look is over/).first()).toBeVisible();
  await page.goto(look);
  await expect(page.getByText("This look is over. Nothing from the account is shown anymore.")).toBeVisible();
  await expect(page.getByText("On the phone today, to check a missing horse").first()).toBeVisible();
});

test("a private note and a refund ask on a member's page", async ({ browser }) => {
  const rider = await idOf(RIDER);
  const note = "Likes a call after 5 pm";
  const bill = "in_clicktest0001";
  await sql("update horsegpt.admins set refund_limit_cents = 1000 where user_id = $1", [(await idOf(HELPER)).id]);
  await sql(`insert into horsegpt.invoices (account_id, stripe_invoice_id, stripe_charge_id, status, currency, gross_cents, paid_at)
    values ($1, $2, 'ch_clicktest0001', 'paid', 'usd', 2500, now()) on conflict do nothing`, [rider.id, bill]);
  try {
    const page = await openAdminAs(browser, HELPER, `/admin/members/${rider.no}`);
    const notes = page.getByRole("region", { name: "Private notes", exact: true });
    await notes.getByLabel("New private note").fill(note);
    await notes.getByRole("button", { name: "Save note" }).click();
    const line = notes.getByRole("listitem").filter({ hasText: note });
    await expect(line).toContainText("Harper Helper");
    await line.getByRole("button", { name: "Remove my note" }).click();
    await line.getByRole("button", { name: "Tap again to remove" }).click();
    await expect(line).toHaveCount(0);

    const bills = page.getByRole("region", { name: "Bills and refunds", exact: true });
    await expect(bills).toContainText("$25.00, Paid");
    await bills.getByText("Ask for a refund", { exact: true }).first().click();
    await bills.getByLabel(/^Amount in dollars/).fill("20");
    await decide(bills, "Ask for a refund", "Tap again to ask");
    await expect(bills.getByRole("alert")).toContainText("Your refund limit is $10.00");
    await bills.getByLabel(/^Amount in dollars/).fill("7.50");
    await decide(bills, "Ask for a refund", "Tap again to ask");
    await expect(bills.getByText(/^Refund asked for: \$7\.50/)).toBeVisible();
    await checkA11y(page, "a member's page");
    await fits(page);
    await goAdmin(page, "/admin/audit?kind=member.");
    await expect(page.getByText("Removed a note on a member").first()).toBeVisible();
  } finally {
    await sql("delete from horsegpt.refunds where invoice_id in (select id from horsegpt.invoices where stripe_invoice_id = $1)", [bill]);
    await sql("delete from horsegpt.invoices where stripe_invoice_id = $1", [bill]);
  }
});
