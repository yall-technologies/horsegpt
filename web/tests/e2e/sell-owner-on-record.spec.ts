import { test, expect } from "@playwright/test";
import { checkA11y, signUpMember, sql } from "./helpers";

// A member who added a horse owns it before anyone fills in its people list, so the sell screen offers the sale at once.
test("sell a horse whose owner was never put on its people list", async ({ page, browser }) => {
  test.setTimeout(90_000);
  const seller = await signUpMember(page, "sellrec");
  const other = await (await browser.newContext(test.info().project.use)).newPage();
  const buyerEmail = await signUpMember(other, "buyrec");
  const [buyer] = await sql<{ no: string; id: string }>(`update horsegpt.accounts set first_name = 'Sample', last_name = 'Buyer' where user_id = (select id from auth.users where email = $1) returning member_no::text as no, user_id as id`, [buyerEmail]);
  const [h] = await sql<{ id: string }>(`insert into horsegpt.animals (owner_id, name, sex, visibility) select id, 'Sample Horse', 'mare', 'members' from auth.users where email = $1 returning id`, [seller]);
  // New horses get an owner line by themselves; horses added before that did not.
  await sql(`delete from horsegpt.animal_ties where animal_id = $1`, [h.id]);

  await page.goto(`/horses/a-${h.id}/people/sell`);
  await expect(page.getByText("You (owner on record)")).toBeVisible({ timeout: 30_000 });
  await expect(page.getByText("so no \u201cowned until\u201d line is added for you")).toBeVisible();
  await expect(page.getByText("the sellers keep a dated")).toHaveCount(0);
  await expect(page.getByTestId("records-pass")).toContainText("the ones you kept to yourself");
  await checkA11y(page, "sell-owner-on-record");
  const box = page.getByLabel("Who is buying", { exact: true });
  await expect(async () => {
    await box.fill("");
    await box.fill(`#${buyer.no}`);
    await page.getByRole("list", { name: "Members found" }).getByRole("button").first().click({ timeout: 3_000 });
  }).toPass({ timeout: 20_000 });
  await page.getByRole("button", { name: "Send to everyone" }).click();
  await expect(page.getByText(/Who has to say yes \(\d of \d done\)/)).toBeVisible({ timeout: 15_000 });

  await other.goto("/needs-you");
  await other.getByRole("button", { name: "Accept", exact: true }).click();
  await expect(other.getByText("Done. You said yes.")).toBeVisible({ timeout: 15_000 });
  const [now] = await sql<{ owner_id: string }>(`select owner_id from horsegpt.animals where id = $1`, [h.id]);
  expect(now.owner_id).toBe(buyer.id);
  // What the screen promised: the sale is kept with its date, and the seller has no line.
  const [kept] = await sql<{ sales: number; lines: number }>(`select
    (select count(*)::int from horsegpt.animal_transfers x where x.animal_id = $1 and x.status = 'accepted' and x.sale_date is not null) as sales,
    (select count(*)::int from horsegpt.animal_ties t join auth.users u on u.id = t.party_user_id where t.animal_id = $1 and u.email = $2) as lines`, [h.id, seller]);
  expect(kept).toEqual({ sales: 1, lines: 0 });
  await other.context().close();
});
