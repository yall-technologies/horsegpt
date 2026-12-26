import { test, expect, type Browser, type Page } from "@playwright/test";
import { checkA11y, signUpMember, sql } from "./helpers";

// A horse's owners over time, clicked through: a registered name beside a barn name, a share sold to a business page, then the
// whole horse sold on, which waits for the business owner as well as the buyer and leaves dated "owned until" lines.
async function member(browser: Browser, last: string) {
  const page = await (await browser.newContext(test.info().project.use)).newPage();
  const email = await signUpMember(page, `own-${last.toLowerCase().slice(0, 8)}`);
  const [u] = await sql<{ id: string; no: string }>(`update horsegpt.accounts set first_name = 'Sample', last_name = $2 where user_id = (select id from auth.users where email = $1) returning user_id as id, member_no::text as no`, [email, last]);
  return { page, id: u.id, no: u.no };
}
async function pick(page: Page, label: string, typed: string) {
  const box = page.getByLabel(label, { exact: true });
  await expect(async () => {
    await box.fill("");
    await box.fill(typed);
    await page.getByRole("list", { name: "Members found" }).getByRole("button").first().click({ timeout: 3_000 });
  }).toPass({ timeout: 20_000 });
}
async function answer(page: Page, button: string) {
  await page.goto("/needs-you");
  await page.getByRole("button", { name: button, exact: true }).click();
  await expect(page.getByText("Done. You said yes.")).toBeVisible({ timeout: 15_000 });
}

test("owners: a business buys a share, then the horse is sold with every owner's yes", async ({ browser }) => {
  test.setTimeout(120_000);
  const tag = Math.random().toString(36).slice(2, 8);
  const [seller, partner, buyer] = await Promise.all([member(browser, "Seller"), member(browser, "Partner"), member(browser, "Buyer")]);
  await sql(`insert into horsegpt.profiles (kind, slug, name, owner_id) values ('business', $1, $2, $3)`, [`llc-${tag}`, `Sample ${tag} LLC`, partner.id]);
  const [h] = await sql<{ id: string }>(`insert into horsegpt.animals (owner_id, name, barn_name, sex, visibility) values ($1, 'Sample Registered Name', 'Biscuit', 'mare', 'members') returning id`, [seller.id]);
  const base = `/horses/a-${h.id}`;
  await seller.page.goto(base);
  await expect(seller.page.getByRole("heading", { name: "Sample Registered Name", level: 1 })).toBeVisible({ timeout: 30_000 });
  await expect(seller.page.getByText("Biscuit").filter({ visible: true }).first()).toBeVisible();

  await seller.page.goto(`${base}/people/shares`);
  await checkA11y(seller.page, "owner-shares");
  await pick(seller.page, "New owner", `Sample ${tag} LLC`);
  await seller.page.getByLabel(/^(?!New owner).* after, percent$/).first().fill("60");
  await seller.page.getByLabel("New owner after, percent").fill("40");
  await seller.page.getByRole("button", { name: "Send for approval" }).click();
  await expect(seller.page.getByText("Sent for approval.", { exact: false })).toBeVisible({ timeout: 15_000 });
  await answer(partner.page, "Approve");
  await partner.page.goto(`${base}/people`);
  await expect(partner.page.getByText("40%").filter({ visible: true }).first()).toBeVisible();
  await partner.page.screenshot({ path: test.info().outputPath("owners.png"), fullPage: true });

  // Owners can sell again 7 days after a share change.
  await sql(`update horsegpt.ownership_changes set decided_at = now() - interval '8 days' where animal_id = $1`, [h.id]);
  await seller.page.goto(`${base}/people/sell`);
  await checkA11y(seller.page, "sell-horse");
  await pick(seller.page, "Who is buying", `#${buyer.no}`);
  await seller.page.getByRole("button", { name: "Send to everyone" }).click();
  await expect(seller.page.getByText(/Who has to say yes \(1 of 3 done\)/)).toBeVisible({ timeout: 15_000 });
  await answer(buyer.page, "Accept");
  const ownerNow = async () => (await sql<{ owner_id: string }>(`select owner_id from horsegpt.animals where id = $1`, [h.id]))[0].owner_id;
  expect(await ownerNow()).toBe(seller.id);
  await answer(partner.page, "Sign");
  expect(await ownerNow()).toBe(buyer.id);
  const past = await sql<{ n: number }>(`select count(*)::int n from horsegpt.animal_ties where animal_id = $1 and role in ('owner', 'co_owner') and status = 'ended' and end_date is not null`, [h.id]);
  expect(past[0].n).toBe(2);
  await buyer.page.goto(`${base}/people/history`);
  await checkA11y(buyer.page, "owner-history");
});

// Manage always said the person had left: the id in the address was compared while still encoded.
test("people: Manage on a business page opens the person who was tapped", async ({ browser }) => {
  const tag = Math.random().toString(36).slice(2, 8);
  const owner = await member(browser, "Teamlead");
  await sql(`insert into horsegpt.profiles (kind, slug, name, owner_id) values ('business', $1, $2, $3)`, [`team-${tag}`, `Sample ${tag} Barn`, owner.id]);
  await owner.page.goto(`/profiles/team-${tag}/people`);
  await owner.page.locator(`a[href*="/profiles/team-${tag}/people/t"]`).filter({ visible: true }).first().click();
  await expect(owner.page.getByRole("heading", { name: /^Sample T/, level: 1 })).toBeVisible({ timeout: 15_000 });
  await expect(owner.page.getByText("This person isn't on the list anymore")).toHaveCount(0);
  await checkA11y(owner.page, "manage-person");
});

// A sale that waits for one co-owner: the leave screen says what leaving does, and when that member's account is closed staff can
// take the share off, so the sale isn't stuck. The buyer is found by member number typed with a #.
test("owners: leaving says it ends the wait, and staff take a closed member's share off", async ({ browser }) => {
  test.setTimeout(120_000);
  const [seller, partner, buyer, staff] = await Promise.all([member(browser, "Seller"), member(browser, "Partner"), member(browser, "Buyer"), member(browser, "Staff")]);
  await sql(`insert into horsegpt.admins (user_id) values ($1) on conflict do nothing`, [staff.id]);
  const [h] = await sql<{ id: string }>(`insert into horsegpt.animals (owner_id, name, sex, visibility) values ($1, 'Sample Shared Mare', 'mare', 'members') returning id`, [seller.id]);
  await sql(`update horsegpt.animal_ties set share_pct = 60 where animal_id = $1 and role = 'owner'`, [h.id]);
  const [tie] = await sql<{ id: string }>(`insert into horsegpt.animal_ties (animal_id, party_user_id, role, permission, status, start_date, source, created_by, responded_at, share_pct) values ($1, $2, 'co_owner', 'edit', 'active', current_date, 'user', $3, now(), 40) returning id`, [h.id, partner.id, seller.id]);
  const base = `/horses/a-${h.id}/people`;
  await seller.page.goto(`${base}/sell`);
  await pick(seller.page, "Who is buying", `#${buyer.no}`);
  await seller.page.getByRole("button", { name: "Send to everyone" }).click();
  await expect(seller.page.getByText(/Who has to say yes \(1 of 3 done\)/)).toBeVisible({ timeout: 15_000 });
  const notice = partner.page.getByText("is waiting only for your answer", { exact: false });
  await partner.page.goto(`${base}/${tie.id}`);
  await expect(partner.page.getByRole("button", { name: /^Leave / })).toBeVisible({ timeout: 15_000 });
  await expect(notice).toHaveCount(0);
  await answer(buyer.page, "Accept");
  await partner.page.goto(`${base}/${tie.id}`);
  await expect(notice).toBeVisible({ timeout: 15_000 });
  await checkA11y(partner.page, "leave-horse");

  await sql(`with s as (select set_config('horsegpt.allow_status_change', 'on', true) v) update horsegpt.accounts set status = 'closed' from s where user_id = $1 and s.v = 'on'`, [partner.id]);
  await staff.page.goto(`/admin/members/${partner.no}`);
  await expect(staff.page.getByText("A sale is waiting")).toBeVisible({ timeout: 15_000 });
  await checkA11y(staff.page, "staff-member-shares");
  const box = staff.page.locator("li", { hasText: "Sample Shared Mare" });
  await box.getByRole("textbox").fill("Account closed, the owner asked us");
  await box.getByRole("button", { name: "Take their share off" }).click();
  await box.getByRole("button", { name: "Tap again to take it off" }).click();
  await expect(staff.page.getByText("Horses they own part of").locator("xpath=ancestor::section").getByText("None.")).toBeVisible({ timeout: 15_000 });
  expect((await sql<{ owner_id: string }>(`select owner_id from horsegpt.animals where id = $1`, [h.id]))[0].owner_id).toBe(buyer.id);
});

test("owners: a yes to a claim can be taken back while a co-owner is asked", async ({ browser }) => {
  test.setTimeout(120_000);
  const [owner, partner, claimer] = await Promise.all([member(browser, "Owner"), member(browser, "Partner"), member(browser, "Claimer")]);
  const [h] = await sql<{ id: string }>(`insert into horsegpt.animals (owner_id, name, sex, visibility) values ($1, 'Sample Claimed Mare', 'mare', 'members') returning id`, [owner.id]);
  await sql(`insert into horsegpt.animal_ties (animal_id, party_user_id, role, permission, status, start_date, source, created_by, responded_at) values ($1, $2, 'co_owner', 'edit', 'active', current_date, 'user', $3, now())`, [h.id, partner.id, owner.id]);
  const [t] = await sql<{ id: string }>(`insert into horsegpt.animal_transfers (animal_id, kind, from_user, to_user, created_by, buyer_yes_at) values ($1, 'claim', $2, $3, $3, now()) returning id`, [h.id, owner.id, claimer.id]);
  await owner.page.goto(`/horses/a-${h.id}/people/sell`);
  await owner.page.getByRole("button", { name: "Cancel the sale" }).click();
  await owner.page.getByRole("button", { name: /Tap again to cancel/ }).click();
  await expect(owner.page.getByLabel("Who is buying", { exact: true })).toBeVisible({ timeout: 15_000 });
  expect((await sql<{ status: string }>(`select status from horsegpt.animal_transfers where id = $1`, [t.id]))[0].status).toBe("cancelled");
});
