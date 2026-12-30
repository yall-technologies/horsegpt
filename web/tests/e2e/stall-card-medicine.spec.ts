import { test, expect } from "@playwright/test";
import { signUpMember, sql } from "./helpers";

// A medicine that starts after today isn't on the stall card yet. One that starts today is.
test("the stall card leaves out a medicine that starts later", async ({ page }) => {
  const email = await signUpMember(page, "card-meds");
  const [{ id }] = await sql<{ id: string }>(
    "insert into horsegpt.animals (owner_id, name, breed, color, sex, foal_year) select id, 'Pepper', 'Quarter Horse', 'Bay', 'mare', 2016 from auth.users where email = $1 returning id", [email]);
  await sql(`insert into horsegpt.medication_plans (animal_id, created_by, drug, every_hours, starts_at)
    select a.id, a.owner_id, m.drug, 12, m.starts from horsegpt.animals a,
      (values ('Nowbute', now() - interval '1 day'), ('Todaybute', now()), ('Futurebute', now() + interval '7 days')) m(drug, starts) where a.id = $1`, [id]);
  await page.goto(`/tools/stall-card/${id}`);
  const card = page.getByTestId("stall-card");
  await expect(card).toContainText("Nowbute");
  await expect(card).toContainText("Todaybute");
  await expect(card).not.toContainText("Futurebute");
});

// Old medicines, finished or still going, never push a current one off the card.
test("a long medicine history doesn't push off what the horse gets now", async ({ page }) => {
  const email = await signUpMember(page, "card-meds-long");
  const [{ id }] = await sql<{ id: string }>(
    "insert into horsegpt.animals (owner_id, name, breed, color, sex, foal_year) select id, 'Juniper', 'Quarter Horse', 'Gray', 'mare', 2014 from auth.users where email = $1 returning id", [email]);
  await sql(`insert into horsegpt.medication_plans (animal_id, created_by, drug, every_hours, starts_at, ends_on)
    select a.id, a.owner_id, m.drug, 12, m.starts, m.ends from horsegpt.animals a,
      (select 'Finished' || n || 'x', now() - interval '400 days' + n * interval '1 day', (now() - interval '300 days')::date from generate_series(1, 25) n
       union all select 'Ongoing' || n || 'x', now() - interval '200 days' + n * interval '1 day', null from generate_series(1, 25) n
       union all select 'Newestbute', now() - interval '1 day', (now() + interval '5 days')::date) m(drug, starts, ends) where a.id = $1`, [id]);
  await page.goto(`/tools/stall-card/${id}`);
  const card = page.getByTestId("stall-card");
  await expect(card).toContainText("Newestbute");
  await expect(card).toContainText("Ongoing1x");
  await expect(card).toContainText("Ongoing25x");
  await expect(card).not.toContainText("Finished");
  await expect(page.getByText("Some details didn't load.")).toHaveCount(0);
});
