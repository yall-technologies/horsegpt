import { expect, test } from "@playwright/test";
import { signInAsMember, SEED_MEMBER, checkA11y } from "./flows/member";
import { sql } from "./helpers";

// Every number, list and switch of the results app is on the Admin screens, by the name an admin reads.
test("the Owner finds every rule and switch of the results app", async ({ page }) => {
  await signInAsMember(page);
  const [user] = await sql<{ id: string }>("select id from auth.users where lower(email) = lower($1)", [SEED_MEMBER.email]);
  const labels = (await sql<{ label: string }>("select label from horsegpt.setting_definitions where app_id = 'results-standings' and category = 'Results' and key ~ '^(results?_|standings_)'")).map((r) => r.label);
  const switches = (await sql<{ key: string }>("select key from horsegpt.feature_flags where key like 'results\\_%'")).map((r) => r.key);
  expect(labels.length).toBeGreaterThanOrEqual(17);
  expect(switches.length).toBeGreaterThanOrEqual(6);
  await sql("insert into horsegpt.admins (user_id, role) values ($1, 'owner') on conflict (user_id) do update set role = 'owner'", [user.id]);
  try {
    await page.goto("/studio/settings");
    const group = page.locator("details", { has: page.getByRole("heading", { name: "Results", exact: true }) });
    await group.locator("summary").click();
    for (const label of labels) await expect(group.getByLabel(label, { exact: true }), label).toBeVisible();
    await checkA11y(page, "results settings");
    await page.goto("/studio/switches");
    // The switches are on the same page as the settings now. Each one is there, can be opened, and reads as a name.
    for (const key of switches) {
      const row = page.getByRole("listitem", { includeHidden: true }).filter({ has: page.locator(`a[href$="${encodeURIComponent(`switch:${key}`)}"]`) });
      await expect(row, key).toHaveCount(1);
      expect(await row.textContent(), key).not.toContain(key);
    }
    await page.goto(`/admin/settings?rule=${encodeURIComponent(`switch:${switches[0]}`)}`);
    await expect(page.getByRole("region", { name: "Change it now", exact: true }).getByRole("combobox")).toBeVisible();
    await page.goto("/studio/tools");
    await expect(page.getByText(/result_records/).first()).toBeVisible();
  } finally {
    await sql("delete from horsegpt.admins where user_id = $1", [user.id]);
  }
});
