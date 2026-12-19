import { test, expect } from "@playwright/test";
import { checkA11y, signUpMember, sql } from "./helpers";

// My Horses W9 on the real database, made-up "TEST" horses only: the public card shows what the owner left open,
// public search finds it, a chip lookup tells the owner, and an edit made with no signal is kept and sent once.
test("public card, search, chip lookup and an offline edit", async ({ page, context }) => {
  const email = await signUpMember(page, "public");
  const tag = `Qx${Date.now().toString(36)}`;
  const [h] = await sql<{ id: string }>(
    `insert into horsegpt.animals (owner_id, name, breed, foal_year) select id, 'TEST ' || $2 || ' Mare', 'Quarter Horse', 2018 from auth.users where email = $1 returning id`, [email, tag]);
  await sql(`update horsegpt.animals set audience = 'public' where id = $1`, [h.id]);
  await sql(`insert into horsegpt_lockbox.animal_identifiers (animal_id, kind, value) values ($1, 'microchip', $2)`, [h.id, `985${Date.now()}`]);

  await page.goto(`/horse/find?q=${tag}`);
  await page.getByRole("list", { name: "Horses found" }).getByRole("link", { name: new RegExp(tag) }).click();
  await expect(page.getByRole("heading", { name: `TEST ${tag} Mare` })).toBeVisible();
  await expect(page.getByText("Quarter Horse")).toBeVisible();
  await expect(page.getByRole("region", { name: "Numbers" })).toHaveCount(1);
  await checkA11y(page, "public-card");

  const [chip] = await sql<{ value: string }>(`select value from horsegpt_lockbox.animal_identifiers where animal_id = $1`, [h.id]);
  await page.goto("/horses/chip");
  await page.getByLabel("Chip number").fill(chip.value);
  await page.getByRole("button", { name: "Look up" }).click();
  await expect(page).toHaveURL(new RegExp(`/horse/m/${h.id}$`));

  await page.goto(`/horses/a-${h.id}/edit`);
  await context.setOffline(true);
  await page.locator("#markings").fill("Star and snip");
  await page.locator("form", { has: page.locator("#sex") }).getByRole("button", { name: /Save changes/ }).click();
  await expect(page.getByRole("status").filter({ hasText: "saved on this phone" })).toBeVisible();
  await context.setOffline(false);
  await expect.poll(async () => (await sql<{ markings: string | null }>(`select markings from horsegpt.animals where id = $1`, [h.id]))[0].markings).toBe("Star and snip");
  const [ops] = await sql<{ n: string }>(`select count(*) n from horsegpt.sync_ops where animal_id = $1`, [h.id]);
  expect(ops.n).toBe("1");
});
