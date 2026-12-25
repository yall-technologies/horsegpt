import { test, expect } from "@playwright/test";
import { randomUUID } from "node:crypto";
import { checkA11y, signUpMember, sql } from "./helpers";

// A member who follows a page can ask to be told about new results, and that choice is kept.
test("results alerts on a page you follow: turn on, kept after a reload, turn off", async ({ page }) => {
  const email = await signUpMember(page, "alertfan");
  const id = randomUUID();
  const owner = `owner-${id.slice(0, 8)}@example.test`;
  const [inv] = await sql<{ code: string }>(`insert into horsegpt.invite_links (invitee_email_hash) values (horsegpt.email_hash($1)) returning code`, [owner]);
  await sql(`insert into auth.users (id, email, raw_user_meta_data) values ($1, $2, $3)`,
    [id, owner, { invite_code: inv.code, first_name: "Alertowner", last_name: "Sample", residence_state: "TX", is_18_plus: true }]);
  const slug = `sample-${id.slice(0, 8)}`;
  await sql(`insert into horsegpt.profiles (owner_id, kind, slug, name) values ($1, 'farm', $2, 'Sample Alert Farm')`, [id, slug]);

  await page.goto(`/profiles/${slug}`);
  await expect(page.getByRole("button", { name: "Tell me about new results" })).toHaveCount(0);
  await page.getByRole("button", { name: /^Follow/ }).click();
  await page.getByRole("button", { name: "Tell me about new results" }).click();
  await expect(page.getByRole("button", { name: "Results alerts on" })).toBeVisible();
  await page.reload();
  await expect(page.getByRole("button", { name: "Results alerts on" })).toHaveAttribute("aria-pressed", "true");
  await checkA11y(page, "results-alerts");
  await page.getByRole("button", { name: "Results alerts on" }).click();
  await expect(page.getByRole("button", { name: "Tell me about new results" })).toBeVisible();
  const [kept] = await sql<{ alerts: boolean }>(`select f.alerts from horsegpt.follows f join auth.users u on u.id = f.follower where u.email = $1 and f.target_kind = 'profile'`, [email]);
  expect(kept.alerts).toBe(false);
});
