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
  await pick(seller.page, "Who is buying", buyer.no);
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
