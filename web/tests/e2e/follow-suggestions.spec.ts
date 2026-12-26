import { test, expect } from "@playwright/test";
import { randomUUID } from "node:crypto";
import { checkA11y, signUpMember, sql } from "./helpers";

// Find people offers someone who follows you before you type a name, and one tap follows them.
test("find people: a follower is offered, followed in one tap, then no longer offered", async ({ page }) => {
  const email = await signUpMember(page, "wholooks");
  const id = randomUUID();
  const fan = `fan-${id.slice(0, 8)}@example.test`;
  const [inv] = await sql<{ code: string }>(`insert into horsegpt.invite_links (invitee_email_hash) values (horsegpt.email_hash($1)) returning code`, [fan]);
  await sql(`insert into auth.users (id, email, raw_user_meta_data) values ($1, $2, $3)`,
    [id, fan, { invite_code: inv.code, first_name: "Samplefan", last_name: "Rider", residence_state: "TX", is_18_plus: true }]);
  await sql(`insert into horsegpt.follows (follower, target_kind, target_id) select $1, 'member', u.id from auth.users u where u.email = $2`, [id, email]);

  await page.goto("/people");
  await expect(page.getByRole("heading", { name: "People and pages you may know" })).toBeVisible();
  await expect(page.getByText("Follows you")).toBeVisible();
  await checkA11y(page, "follow-suggestions");
  await page.getByRole("button", { name: /^Follow Samplefan/ }).click();
  await expect(page.getByRole("button", { name: /^Follow Samplefan/ })).toHaveCount(0);
  const [kept] = await sql<{ n: string }>(`select count(*) n from horsegpt.follows f join auth.users u on u.id = f.follower where u.email = $1 and f.target_id = $2`, [email, id]);
  expect(Number(kept.n)).toBe(1);
});
