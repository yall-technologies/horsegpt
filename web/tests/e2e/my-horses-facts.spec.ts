import { test, expect } from "@playwright/test";
import { checkA11y, signUpMember, sql } from "./helpers";

// My Horses W8 on the real database: on a made-up "TEST" horse, a registry foal year waits beside the member's
// (Use this), and a typed dam with no match gets an unclaimed page that is linked.
test("facts with sources and an unclaimed dam page", async ({ page }) => {
  const email = await signUpMember(page, "facts");
  const [h] = await sql<{ id: string }>(
    `insert into horsegpt.animals (owner_id, name, foal_year, dam) select id, 'TEST Facts Mare', 2019, 'TEST Nobody Dam ' || substr(md5(random()::text), 1, 6)
     from auth.users where email = $1 returning id`, [email]);
  await sql(`select horsegpt.fact_offer($1, 'foal_year', '2018', 'registry', 'test')`, [h.id]);
  await page.goto(`/horses/a-${h.id}`);
  const facts = page.getByRole("region", { name: "Facts and sources" });
  await expect(facts.getByText("The registry says 2018, you have 2019")).toBeVisible();
  await checkA11y(page, "horse-facts");
  await facts.getByRole("button", { name: "Use this" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Saved." })).toBeVisible();
  const [y] = await sql<{ foal_year: number }>(`select foal_year from horsegpt.animals where id = $1`, [h.id]);
  expect(y.foal_year).toBe(2018);
  await page.getByRole("region", { name: "Facts and sources" }).getByRole("button", { name: /Make a page for TEST Nobody Dam/ }).click();
  await expect(page.getByRole("status").filter({ hasText: "Page made and linked." })).toBeVisible();
  const [p] = await sql<{ n: string }>(`select count(*) n from horsegpt.animal_parentage where animal_id = $1 and side = 'dam' and parent_animal_id is not null`, [h.id]);
  expect(p.n).toBe("1");
});
