import { expect, test } from "@playwright/test";
import { signInAsMember, SEED_MEMBER, checkA11y } from "./flows/member";
import { sql } from "./helpers";

const KEY = "owner_change_wait_days";

// The settings sit in closed groups. A tap opens one, and a change in it is saved.
test("the Owner opens a group of settings and changes one", async ({ page }) => {
  await signInAsMember(page);
  const [user] = await sql<{ id: string }>("select id from auth.users where lower(email) = lower($1)", [SEED_MEMBER.email]);
  const [before] = await sql<{ value: unknown }>("select value from horsegpt.system_settings where key = $1", [KEY]);
  await sql("insert into horsegpt.admins (user_id, role) values ($1, 'owner') on conflict (user_id) do update set role = 'owner'", [user.id]);
  try {
    await page.goto("/studio/settings");
    const group = page.locator("details", { has: page.getByRole("heading", { name: "Horses", exact: true }) });
    const box = group.getByLabel("Days between owner changes");
    await expect(box).toBeHidden();
    await group.locator("summary").click();
    await expect(box).toBeVisible();
    await checkA11y(page, "settings with one group open");
    const row = group.getByRole("listitem").filter({ has: page.getByLabel("Days between owner changes") });
    await box.fill("8");
    await row.getByRole("textbox", { name: /^Reason/ }).fill("Trying the settings screen");
    await row.getByRole("button", { name: "Save" }).click();
    await expect(group.getByRole("status")).toBeVisible();
    const [after] = await sql<{ value: unknown }>("select value from horsegpt.system_settings where key = $1", [KEY]);
    expect(String(after.value)).toBe("8");
  } finally {
    await sql("update horsegpt.system_settings set value = $2::jsonb where key = $1", [KEY, JSON.stringify(before.value)]);
    await sql("delete from horsegpt.admins where user_id = $1", [user.id]);
  }
});
