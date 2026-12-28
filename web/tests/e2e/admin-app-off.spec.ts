import { expect, test } from "@playwright/test";
import { checkA11y, sql } from "./helpers";
import { decide, fits, goAdmin, HELPER, ON_ADMIN_SITE, openAdminAs, openAs, OWNER, RIDER, staffGoHome } from "./admin-people";

test.use(ON_ADMIN_SITE);
test.afterAll(staffGoHome);

const NEWS = `/admin/settings?rule=${encodeURIComponent("switch:app_news")}`;
const REPAIRS = `/admin/settings?rule=${encodeURIComponent("switch:maintenance_mode")}`;
const flag = (key: string, on: boolean) => sql("update horsegpt.feature_flags set enabled = $2 where key = $1", [key, on]);

test("an app turned off closes for members, comes off their menu, and opens again", async ({ browser }) => {
  const staff = await openAdminAs(browser, OWNER, NEWS);
  const member = await openAs(browser, RIDER, "/news");
  const closed = member.getByText("This part is turned off right now");
  try {
    await expect(member).toHaveURL(/\/news/);
    await expect(closed).toBeHidden();
    const now = staff.getByRole("region", { name: "Change it now", exact: true });
    await now.getByRole("combobox").selectOption("false");
    await decide(now, "Save");
    await expect(now.getByRole("status")).toHaveText("Saved. It works right away.");

    await member.reload();
    await expect(closed).toBeVisible();
    await fits(member);
    await checkA11y(member, "an app that is off");
    await member.goto("/support");
    await expect(member.locator('a[href="/news"]')).toHaveCount(0);

    await staff.reload();
    await now.getByRole("combobox").selectOption("true");
    await decide(now, "Save");
    await expect(now.getByRole("status")).toBeVisible();
    await member.goto("/news");
    await expect(closed).toBeHidden();
  } finally { await flag("app_news", true); }
});

test("an app can be for some plans or kinds of members only", async ({ browser }) => {
  const [before] = await sql<{ row: string }>("select to_jsonb(f)::text as row from horsegpt.feature_flags f where key = 'app_news'");
  const staff = await openAdminAs(browser, OWNER, NEWS);
  try {
    const who = staff.getByRole("region", { name: "Who sees this app", exact: true });
    await who.getByRole("group", { name: /^Only these kinds of members/ }).getByRole("checkbox").first().check();
    await decide(who, "Save who sees it");
    await expect(who.getByRole("status")).toHaveText("Saved. It works on the next page a member opens.");
    const member = await openAs(browser, RIDER, "/news");
    await expect(member.getByText("This part is turned off right now")).toBeVisible();
  } finally {
    await sql(`update horsegpt.feature_flags f set (${await columns()}) = (select ${await columns("r.")} from jsonb_populate_record(null::horsegpt.feature_flags, $1::jsonb) r) where f.key = 'app_news'`, [before.row]);
  }
});

/** Every column of the switch table but its key, to put a row back just as it was. */
async function columns(prefix = "") {
  const rows = await sql<{ c: string }>(`select column_name as c from information_schema.columns
    where table_schema = 'horsegpt' and table_name = 'feature_flags' and column_name <> 'key' and is_generated = 'NEVER' order by ordinal_position`);
  return rows.map((r) => prefix + r.c).join(", ");
}

test("closed for repairs shows members a note, and staff keep the whole site", async ({ browser }) => {
  const staff = await openAdminAs(browser, HELPER, REPAIRS);
  const member = await openAs(browser, RIDER, "/support");
  try {
    const now = staff.getByRole("region", { name: "Change it now", exact: true });
    await now.getByRole("combobox").selectOption("true");
    await decide(now, "Save");
    await expect(now.getByRole("status")).toBeVisible();
    await member.reload();
    await expect(member.getByRole("heading", { level: 1 })).toHaveText("Closed for a short repair");
    await expect(member.getByText("Your records are safe.")).toBeVisible();
    await checkA11y(member, "closed for repairs");
    await fits(member);
    await member.getByRole("link", { name: "Read the help pages" }).click();
    await expect(member).toHaveURL(/\/help/);
    await goAdmin(staff, "/admin/settings");
    await expect(staff.getByRole("heading", { level: 1 })).toHaveText("Rules and settings");
  } finally { await flag("maintenance_mode", false); }
  await member.goto("/support");
  await expect(member.getByRole("heading", { level: 1 })).toHaveText("Help and support");
});
