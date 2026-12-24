import { expect, test } from "@playwright/test";
import { signInAsMember } from "./flows/member";
import { sql } from "./helpers";

// The same error many times is one line on the admin home, and Done takes it away.
test("an error that keeps happening is one task an admin can finish", async ({ page }, info) => {
  await signInAsMember(page);
  const email = process.env.E2E_MEMBER_EMAIL ?? "e2e.member@example.test";
  const [me] = await sql<{ id: string }>(`select id from auth.users where lower(email) = lower($1)`, [email]);
  await sql(`insert into horsegpt.admins (user_id) values ($1) on conflict do nothing`, [me.id]);
  await sql(`delete from horsegpt_lockbox.rate_hits where bucket = 'error_note'`).catch(() => undefined);
  const title = `TypeError: sample ${info.project.name} error`;
  const print = Date.now().toString(16).padStart(16, "0");
  try {
    for (let i = 0; i < 12; i++) expect((await page.request.post("/api/errors", { data: { print, area: "page:horses", title } })).status()).toBe(204);
    expect((await page.request.post("/api/errors", { data: { print: "x", area: "page:horses", title } })).status()).toBe(400);
    await page.goto("/admin");
    const row = page.locator("#problems li, [aria-labelledby] li").filter({ hasText: title });
    await expect(row).toHaveCount(1);
    await expect(row).toContainText("12 times");
    if (process.env.SHOT_DIR) await page.screenshot({ path: `${process.env.SHOT_DIR}/error-tasks-${info.project.name}.png`, fullPage: true });
    await row.getByRole("button", { name: /mark done/i }).click();
    await expect(row).toHaveCount(0);
  } finally {
    await sql(`delete from horsegpt.admin_alerts where message like $1`, [`${title}%`]);
    await sql(`delete from horsegpt.app_errors where print = $1`, [print]);
    await sql(`delete from horsegpt.admins where user_id = $1`, [me.id]);
  }
});
