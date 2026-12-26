import { expect, test } from "@playwright/test";
import { SEED_MEMBER, signInAsMember } from "./flows/member";
import { checkA11y, signUpMember, sql } from "./helpers";

// The page hides sideways overflow, so a page that is too wide doesn't scroll: its right edge is just cut off.
test("the Apps page fits the screen, so its search box and every pin can be reached", async ({ page }) => {
  await signUpMember(page, "apps-width");
  await page.goto("/apps");
  const search = page.getByRole("searchbox", { name: "Filter apps" });
  await expect(search).toBeVisible();
  const pins = page.getByRole("button", { name: /^(Pin|Unpin) / });
  expect(await pins.count()).toBeGreaterThan(5);
  const right = await pins.evaluateAll((all) => Math.max(...all.map((pin) => pin.getBoundingClientRect().right)));
  const box = await search.boundingBox();
  const width = await page.evaluate(() => window.innerWidth);
  expect(right).toBeLessThanOrEqual(width);
  expect(box!.x + box!.width).toBeLessThanOrEqual(width);
  await checkA11y(page, "apps page");
});

test("the roadmap fits the screen while the item in progress has a long source name", async ({ page }) => {
  await signInAsMember(page);
  const [user] = await sql<{ id: string }>("select id from auth.users where lower(email) = lower($1)", [SEED_MEMBER.email]);
  const [active] = await sql<{ id: string; source: string }>("select id, source_citation as source from horsegpt.roadmap_items where status = 'ACTIVE_BRANCH' limit 1");
  const long = `drive:${"Sample_checklist_name_".repeat(3)}`;
  await sql("insert into horsegpt.admins (user_id) values ($1) on conflict do nothing", [user.id]);
  await sql("update horsegpt.roadmap_items set source_citation = $1 where id = $2", [long, active.id]);
  try {
    await page.goto("/studio/roadmap");
    await expect(page.getByRole("region", { name: "Single active build lock" }).getByText(long)).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth - window.screen.width)).toBeLessThanOrEqual(0);
  } finally {
    await sql("update horsegpt.roadmap_items set source_citation = $1 where id = $2", [active.source, active.id]);
    await sql("delete from horsegpt.admins where user_id = $1", [user.id]);
  }
});
