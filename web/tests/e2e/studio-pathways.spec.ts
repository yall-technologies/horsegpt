import { expect, test } from "@playwright/test";
import { signInAsMember, SEED_MEMBER, checkA11y } from "./flows/member";
import { sql } from "./helpers";

// Flow: an admin finds a horse by name, follows a link to another record, and searches every pathway.
test("an admin looks up a horse and follows its links", async ({ page }) => {
  await signInAsMember(page);
  const [user] = await sql<{ id: string }>("select id from auth.users where lower(email) = lower($1)", [SEED_MEMBER.email]);
  const [horse] = await sql<{ id: string; name: string }>("select id, name from horsegpt.animals where owner_id = $1 order by created_at limit 1", [user.id]);
  await sql("insert into horsegpt.admins (user_id) values ($1) on conflict do nothing", [user.id]);
  try {
    await page.goto("/studio/pathways");
    // A long pathway name must wrap: on a phone, a page wider than the screen puts taps in the wrong place.
    expect(await page.evaluate(() => document.documentElement.scrollWidth - window.screen.width)).toBeLessThanOrEqual(0);
    const lookup = page.getByRole("region", { name: "Follow a record" });
    await lookup.getByLabel("Name, table or UUID").fill(horse.id);
    await lookup.getByRole("button", { name: "Look up" }).click();
    await expect(lookup.getByText(horse.name)).toBeVisible();
    await expect(lookup.getByText("owned by")).toBeVisible();
    await checkA11y(page, "studio pathways");
    await lookup.getByRole("listitem").filter({ hasText: "owned by" }).getByRole("link").click();
    await expect(lookup.getByText(user.id)).toBeVisible();
    await expect(lookup.getByRole("link", { name: horse.name }).first()).toBeVisible();

    await page.getByLabel("Search pathways").fill("blocks");
    await page.getByRole("button", { name: "Search", exact: true }).click();
    await expect(page.getByText("blocks__involves · On")).toBeVisible();
    await page.goto("/studio/pathways");
    await page.getByRole("link", { name: "Next" }).click();
    await expect(page.getByRole("link", { name: "Previous" })).toBeVisible();
  } finally {
    await sql("delete from horsegpt.admins where user_id = $1", [user.id]);
  }
});
