import { expect, test, type Page } from "@playwright/test";
import { checkA11y, sql } from "./helpers";
import { decide, fits, formWith, goAdmin, HELPER, ON_ADMIN_SITE, openAdminAs, OWNER, runJob, staffGoHome, WHY } from "./admin-people";

test.use(ON_ADMIN_SITE);
test.afterAll(staffGoHome);

const KEY = "owner_change_wait_days";
const NAME = "Days between owner changes";
const RULE = `/admin/settings?rule=${encodeURIComponent(`setting:${KEY}`)}`;
const OWNER_KEY = "grace_days";
const OWNER_NAME = "Grace days after a failed renewal";
const OWNER_RULE = `/admin/settings?rule=${encodeURIComponent(`setting:${OWNER_KEY}`)}`;
const valueOf = async (key: string) => String((await sql<{ value: unknown }>("select value from horsegpt.system_settings where key = $1", [key]))[0].value);
const setTo = (key: string, value: string) => sql("update horsegpt.system_settings set value = $2::jsonb where key = $1", [key, value]);
const section = (page: Page, title: string) => page.getByRole("region", { name: title, exact: true });
/** A day and time box takes this: Central time, some hours from now. */
const central = (ms: number) => new Date(Date.now() + ms).toLocaleString("sv-SE", { timeZone: "America/Chicago" }).slice(0, 16).replace(" ", "T");
const DAY = 86_400_000;

test("a tap opens a group of settings, and a change in it is saved", async ({ browser }) => {
  const before = await valueOf(KEY);
  const page = await openAdminAs(browser, OWNER, "/admin/settings");
  try {
    const group = page.locator("details", { has: page.getByRole("heading", { name: "Horses", exact: true }) });
    const box = group.getByLabel(NAME);
    await expect(box).toBeHidden();
    await fits(page);
    await group.locator("summary").first().click();
    await expect(box).toBeVisible();
    await checkA11y(page, "rules with one group open");
    await box.fill("8");
    // The box gives way to the "Saved" line, so the row is found by its link.
    const row = group.getByRole("listitem").filter({ has: page.locator(`a[href="${RULE}"]`) });
    await decide(row, "Save");
    await expect(row.getByRole("status")).toHaveText("Saved. It works right away.");
    expect(await valueOf(KEY)).toBe("8");
  } finally { await setTo(KEY, before); }
});

test("the Owner finds a rule by its words, changes it, and puts the older value back", async ({ browser }) => {
  const before = await valueOf(KEY);
  const page = await openAdminAs(browser, OWNER, "/admin/settings");
  try {
    await page.getByLabel(/^Find a rule/).fill("days owner changes");
    await page.getByRole("button", { name: "Search", exact: true }).click();
    await expect(page.getByText("1 rule found.")).toBeVisible();
    await page.getByRole("link", { name: "Older values, and change it later" }).click();
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(NAME);
    const now = section(page, "Change it now");
    await now.getByLabel(NAME).fill("9");
    await decide(now, "Save", undefined, "Nine days is fairer");
    await expect(now.getByRole("status")).toHaveText("Saved. It works right away.");
    const older = section(page, "Older values");
    const last = older.getByRole("listitem").first();
    await expect(last).toContainText("Nine days is fairer");
    await expect(last).toContainText("Olive Owner");
    await checkA11y(page, "one rule");
    await fits(page);
    await last.getByText("Put this older value back").click();
    await decide(last, "Put it back");
    await expect.poll(() => valueOf(KEY)).toBe(before);
    await expect(page.getByText(/^Now: /)).toContainText(`Now: ${before} `);
    await goAdmin(page, "/admin/settings?q=zebra+crossing");
    await expect(page.getByText("No rule has those words")).toBeVisible();
  } finally { await setTo(KEY, before); }
});

test("a change set for later waits on the page, then happens at its time", async ({ browser }) => {
  const before = await valueOf(KEY);
  const page = await openAdminAs(browser, OWNER, RULE);
  try {
    const later = section(page, "Change it later");
    await later.getByLabel(NAME).fill("11");
    await later.getByLabel("When it should start").fill(central(DAY));
    await decide(later, "Set for that time");
    await expect(later.getByRole("status")).toHaveText("Saved. The change is made at that time.");
    await goAdmin(page, "/admin/settings");
    const waiting = section(page, "Changes that are waiting");
    await expect(waiting).toContainText(NAME);
    await expect(waiting).toContainText("Planned");
    expect(await valueOf(KEY)).toBe(before);
    await sql("update horsegpt.rule_plans set run_at = now() - interval '1 minute' where rule_key = $1 and status = 'planned'", [KEY]);
    await runJob("svc_rule_plans_run");
    expect(await valueOf(KEY)).toBe("11");
    await page.reload();
    await expect(waiting).toBeHidden();
  } finally {
    await sql("delete from horsegpt.rule_plans where rule_key = $1", [KEY]);
    await setTo(KEY, before);
  }
});

test("a helper asks for an Owner-only change, and the Owner's yes makes it", async ({ browser }) => {
  const before = await valueOf(OWNER_KEY);
  const helper = await openAdminAs(browser, HELPER, OWNER_RULE);
  try {
    await expect(section(helper, "Change it now")).toHaveCount(0);
    const ask = section(helper, "Ask the Owner");
    await ask.getByLabel(OWNER_NAME).fill("5");
    await decide(ask, "Ask the Owner", undefined, "Members asked for less time");
    await expect(ask.getByRole("status")).toHaveText("Sent. The Owner sees it at the top of this page.");
    expect(await valueOf(OWNER_KEY)).toBe(before);
    await goAdmin(helper, "/admin/settings");
    await expect(section(helper, "Changes that are waiting").getByRole("button", { name: "Say yes" })).toHaveCount(0);

    const owner = await openAdminAs(browser, OWNER, "/admin/settings");
    const waiting = section(owner, "Changes that are waiting");
    await expect(waiting).toContainText("Members asked for less time");
    await checkA11y(owner, "a change that waits for the Owner");
    await decide(waiting, "Say yes");
    await expect.poll(() => valueOf(OWNER_KEY)).toBe("5");
  } finally {
    await sql("delete from horsegpt.rule_plans where rule_key = $1", [OWNER_KEY]);
    await setTo(OWNER_KEY, before);
  }
});

test("a helper can turn a money switch off, and only the Owner turns it on, with two presses", async ({ browser }) => {
  const key = "promo_codes";
  const at = `/admin/settings?rule=${encodeURIComponent(`switch:${key}`)}`;
  const isOn = async () => (await sql<{ enabled: boolean }>("select enabled from horsegpt.feature_flags where key = $1", [key]))[0].enabled;
  const before = await isOn();
  try {
    await sql("update horsegpt.feature_flags set enabled = true where key = $1", [key]);
    const helper = await openAdminAs(browser, HELPER, at);
    const now = section(helper, "Change it now");
    await now.getByRole("combobox").selectOption("false");
    await decide(now, "Save");
    await expect(now.getByRole("status")).toBeVisible();
    expect(await isOn()).toBe(false);
    await helper.reload();
    await expect(helper.getByText("Only the Owner can turn it on, so it can\u2019t be planned or asked for here.")).toBeVisible();
    await expect(section(helper, "Ask the Owner")).toHaveCount(0);
    await now.getByRole("combobox").selectOption("true");
    await decide(now, "Save");
    await expect(now.getByRole("alert")).toBeVisible();
    expect(await isOn()).toBe(false);

    const owner = await openAdminAs(browser, OWNER, at);
    const mine = section(owner, "Change it now");
    await expect(owner.getByText("You turn it on above, by pressing Save twice. It can\u2019t be planned for later.")).toBeVisible();
    await checkA11y(owner, "a money switch that is off");
    await fits(owner);
    await mine.getByRole("combobox").selectOption("true");
    await decide(mine, "Save");
    await expect(mine.getByRole("alert")).toContainText("Press Save again within 10 minutes");
    expect(await isOn()).toBe(false);
    await mine.getByRole("button", { name: "Save", exact: true }).click();
    await expect(mine.getByRole("status")).toHaveText("Saved. It works right away.");
    expect(await isOn()).toBe(true);
    // Now it is on, a plan may turn it off; one that says on is refused in plain words.
    await owner.reload();
    const later = section(owner, "Change it later");
    await later.getByRole("combobox").selectOption("true");
    await later.getByLabel("When it should start").fill(central(DAY));
    await decide(later, "Set for that time");
    await expect(later.getByRole("alert")).toContainText("Only the Owner can let money move, by pressing Save twice");
  } finally { await sql("update horsegpt.feature_flags set enabled = $2 where key = $1", [key, before]); }
});

test("a helper stops payouts with one press, and only the Owner lifts the stop, with two", async ({ browser }) => {
  const key = "payout_freeze";
  const at = `/admin/settings?rule=${encodeURIComponent(`switch:${key}`)}`;
  const isOn = async () => (await sql<{ enabled: boolean }>("select enabled from horsegpt.feature_flags where key = $1", [key]))[0].enabled;
  const before = await isOn();
  try {
    await sql("update horsegpt.feature_flags set enabled = false where key = $1", [key]);
    const helper = await openAdminAs(browser, HELPER, at);
    const now = section(helper, "Change it now");
    await now.getByRole("combobox").selectOption("true");
    await decide(now, "Save", undefined, "Something looks wrong with a payout");
    await expect(now.getByRole("status")).toHaveText("Saved. It works right away.");
    expect(await isOn()).toBe(true);
    await helper.reload();
    await expect(helper.getByText("This stops money. Only the Owner can turn it off")).toBeVisible();
    await checkA11y(helper, "payouts stopped, seen by a helper");
    await fits(helper);
    await now.getByRole("combobox").selectOption("false");
    await decide(now, "Save");
    await expect(now.getByRole("alert")).toBeVisible();
    expect(await isOn()).toBe(true);

    const owner = await openAdminAs(browser, OWNER, at);
    const mine = section(owner, "Change it now");
    await mine.getByRole("combobox").selectOption("false");
    await decide(mine, "Save");
    await expect(mine.getByRole("alert")).toContainText("Press Save again within 10 minutes");
    expect(await isOn()).toBe(true);
    await mine.getByRole("button", { name: "Save", exact: true }).click();
    await expect(mine.getByRole("status")).toHaveText("Saved. It works right away.");
    expect(await isOn()).toBe(false);
  } finally { await sql("update horsegpt.feature_flags set enabled = $2 where key = $1", [key, before]); }
});

test("the Owner sees what was different at a time, and puts it all back", async ({ browser }) => {
  const before = await valueOf(KEY);
  const page = await openAdminAs(browser, OWNER, RULE);
  try {
    // The change has to be newer than the minute that is picked, so the log line is dated as now and the pick is the minute before.
    const then = central(-60_000);
    const now = section(page, "Change it now");
    await now.getByLabel(NAME).fill("13");
    await decide(now, "Save");
    await expect(now.getByRole("status")).toBeVisible();
    await goAdmin(page, "/admin/settings");
    const back = section(page, "How it was before");
    await back.getByLabel("Day and time (Central)").fill(then);
    await back.getByRole("button", { name: "Show", exact: true }).click();
    await expect(back.getByRole("listitem").filter({ hasText: NAME })).toContainText("13");
    await decide(formWith(back, "Put them all back", "Tap again to put them all back"), "Put them all back", "Tap again to put them all back", WHY);
    await expect.poll(() => valueOf(KEY)).toBe(before);
  } finally { await setTo(KEY, before); }
});
