import { test, expect } from "@playwright/test";
import { checkA11y, signUpMember, sql } from "./helpers";

// My Horses W6 on the real database, with the ownership switch on for this test only (one worker; restored after):
// the owner of a made-up "TEST" horse sees 100%, splits it with a named person in one save, and the screen shows both.
test("Shares on the one ownership table", async ({ page }) => {
  await sql(`update horsegpt.feature_switches set enabled = true where key = 'my_horses_shares_on'`);
  try {
    const email = await signUpMember(page, "ownership");
    const [h] = await sql<{ id: string }>(
      `insert into horsegpt.animals (owner_id, name) select id, 'TEST Share Mare' from auth.users where email = $1 returning id`, [email]);
    await page.goto(`/horses/a-${h.id}/people/shares`);
    const owners = page.getByRole("region", { name: "Owners" });
    await expect(owners.getByText("100%")).toBeVisible();
    await checkA11y(page, "ownership-shares");
    const form = page.getByRole("form", { name: "Change shares" });
    await form.getByRole("textbox", { name: / percent$/ }).first().fill("75");
    await form.getByLabel("Add an owner").fill("Test Partner Person");
    await form.getByLabel("Percent", { exact: true }).fill("25");
    await form.getByRole("button", { name: "Send change" }).click();
    await expect(owners.getByText("25%")).toBeVisible();
    await expect(owners.getByText("Test Partner Person")).toBeVisible();
  } finally {
    await sql(`update horsegpt.feature_switches set enabled = false where key = 'my_horses_shares_on'`);
  }
});
