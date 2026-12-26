import { expect, test } from "@playwright/test";
import { signInAsMember } from "./flows/member";
import { sql } from "./helpers";

const TITLE = "NBHA barrel knocked over";

test("an admin reads a rule with its source and saves a change as the next version", async ({ page }) => {
  await signInAsMember(page);
  const [me] = await sql<{ id: string }>("select id from auth.users where lower(email) = lower($1)",
    [process.env.E2E_MEMBER_EMAIL ?? "e2e.member@example.test"]);
  await sql("insert into horsegpt.admins (user_id) values ($1) on conflict do nothing", [me.id]);
  try {
    await page.goto("/studio/rulebook");
    const line = page.getByTestId("rulebook-rules").getByRole("listitem").filter({ hasText: TITLE });
    await expect(line).toContainText("Touching a barrel is allowed");
    await expect(line.getByRole("link", { name: /Read the source/ })).toHaveAttribute("href", /^https:\/\/nbha\.com\//);
    await line.getByText("Change this rule").click();
    await line.getByLabel("In short").fill("No time at all");
    await line.getByLabel("Reason (saved in the audit log)").fill("Checking the edit on made-up words.");
    await line.getByRole("button", { name: "Save rule" }).click();
    await expect(line).toContainText("v2 · No time at all");
    const kept = await sql<{ amount_text: string }>("select amount_text from horsegpt.rulebook_rules where title = $1 and valid_to is not null", [TITLE]);
    expect(kept.map((r) => r.amount_text)).toEqual(["No time"]);
  } finally {
    await sql("delete from horsegpt.rulebook_rules where title = $1 and version > 1", [TITLE]);
    await sql("update horsegpt.rulebook_rules set valid_to = null where title = $1", [TITLE]);
    await sql("delete from horsegpt.admins where user_id = $1", [me.id]);
  }
});
