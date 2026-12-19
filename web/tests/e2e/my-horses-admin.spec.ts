import { test, expect } from "@playwright/test";
import { checkA11y, signUpMember, sql } from "./helpers";

// My Horses W10 on the real database, made-up "TEST" rows only: an admin finds a missing Spanish word and adds it,
// turns down a fix request, sees chip lookups, and views one member's horses with a reason that is logged.
test("My Horses admin: words, fix requests, chip lookups and view-as", async ({ page }) => {
  const email = await signUpMember(page, "mhadmin");
  const tag = `qa${Date.now().toString(36)}`.slice(0, 12).padEnd(12, "0");
  const [me] = await sql<{ id: string }>(`select id from auth.users where email = $1`, [email]);
  await sql(`insert into horsegpt.admins (user_id, note) values ($1, 'e2e my horses admin') on conflict do nothing`, [me.id]);
  await sql(`update horsegpt.accounts set public_handle = $2 where user_id = $1`, [me.id, tag]);
  const [h] = await sql<{ id: string }>(`insert into horsegpt.animals (owner_id, name, breed) values ($1, 'TEST ' || $2 || ' Gelding', 'Quarter Horse') returning id`, [me.id, tag]);
  await sql(`insert into horsegpt.word_list (list, key) values ('color', $1)`, [tag]);
  await sql(`insert into horsegpt.word_labels (list, key, language, label) values ('color', $1, 'en', 'TEST ' || $1)`, [tag]);
  await sql(`insert into horsegpt.data_fixes (reporter, target_kind, target_id, kind, field, suggested_value, current_value, note)
             values ($1, 'animal', $2, 'fix', 'breed', 'Paint', 'Quarter Horse', 'TEST papers say Paint')`, [me.id, h.id]);

  await page.goto("/admin/my-horses");
  await expect(page.getByRole("heading", { name: "My Horses", level: 1 })).toBeVisible();
  await checkA11y(page, "my-horses-admin");

  await page.goto("/admin/my-horses/words?list=color&lang=es&missing=1");
  await expect(page.getByRole("heading", { name: new RegExp(`TEST ${tag}`) })).toBeVisible();
  await page.getByLabel("Language es (missing)").last().fill(`PRUEBA ${tag}`);
  await page.getByRole("button", { name: "Save es" }).last().click();
  await expect(page.getByRole("status").filter({ hasText: "Saved" })).toBeVisible();
  await expect(page.getByRole("heading", { name: new RegExp(`TEST ${tag}`) })).toHaveCount(0);
  await checkA11y(page, "my-horses-admin-words");

  await page.goto("/admin/my-horses/fixes");
  const card = page.getByRole("listitem").filter({ hasText: `TEST ${tag} Gelding` });
  await expect(card.getByText("Paint", { exact: true })).toBeVisible();
  await checkA11y(page, "my-horses-admin-fixes");
  await card.getByRole("button", { name: "Turn down" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Saved" })).toBeVisible();
  const [fix] = await sql<{ status: string }>(`select status from horsegpt.data_fixes where target_id = $1`, [h.id]);
  expect(fix.status).not.toBe("open");

  await page.goto("/admin/my-horses/chips");
  await expect(page.getByRole("heading", { name: "Chip lookups", level: 1 })).toBeVisible();
  await checkA11y(page, "my-horses-admin-chips");

  await page.goto("/admin/my-horses/view-as");
  await page.getByLabel("Member @handle").fill(`@${tag}`);
  await page.getByLabel("Why you need to look").fill("TEST support question");
  await page.getByRole("button", { name: "Look" }).click();
  await expect(page.getByText(`TEST ${tag} Gelding`)).toBeVisible();
  await expect(page.getByText("They can: Owner", { exact: false })).toBeVisible();
  await checkA11y(page, "my-horses-admin-view-as");
  const [log] = await sql<{ n: string }>(`select count(*) as n from horsegpt.audit_log where action = 'my_horses.view_as' and target_id = $1`, [me.id]);
  expect(Number(log.n)).toBeGreaterThan(0);
});
