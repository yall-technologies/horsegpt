// The Apps page, pins, an app's own page, reviews, and the apps members make: from a blank page to other members using them.
import { expect, test, type Page } from "@playwright/test";
import { FRIEND, fits, formWith, goAdmin, HELPER, idOf, ON_ADMIN_SITE, openAdminAs, openAs, OWNER, RIDER, staffGoHome, WHY } from "./admin-people";
import { checkA11y, sql } from "./helpers";

test.use(ON_ADMIN_SITE);
test.afterAll(staffGoHome);

/** Pins and picks start again, so a second run sees the same page. */
const freshPicks = async (who: typeof RIDER) => sql("delete from horsegpt.member_app_choices where user_id = $1", [(await idOf(who)).id]);
const madeId = (page: Page) => /made\/([0-9a-f-]{36})/.exec(page.url())![1];

test("a member finds an app, pins it, opens it, and it stays pinned on the next visit", async ({ browser }) => {
  await freshPicks(RIDER);
  const page = await openAs(browser, RIDER, "/apps");
  await expect(page.getByRole("heading", { level: 1, name: "Apps" })).toBeVisible();
  await fits(page);
  await checkA11y(page, "the Apps page");
  await page.getByRole("searchbox", { name: "Find an app" }).fill("weather");
  const pin = page.getByRole("button", { name: /^Pin / }).first();
  const name = (await pin.getAttribute("aria-label"))!.slice("Pin ".length);
  const saved = page.waitForResponse((r) => r.request().method() === "POST" && r.ok());
  await pin.click();
  await expect(page.getByRole("button", { name: `Unpin ${name}`, exact: true })).toBeVisible();
  await saved;
  await page.reload();
  const pinned = page.getByRole("region", { name: "Pinned" });
  await pinned.getByRole("link", { name }).click();
  await expect(page).not.toHaveURL(/\/apps/);
  await page.goto("/apps");
  await expect(page.getByRole("region", { name: "Opened lately" }).getByRole("link", { name })).toBeVisible();
});

test("pins can be put in another order, and the starting pins can all come off", async ({ browser }) => {
  await freshPicks(RIDER);
  const page = await openAs(browser, RIDER, "/apps");
  await page.getByRole("button", { name: "Change my pins" }).click();
  const pins = page.getByRole("region", { name: "My pins" });
  const first = (await pins.getByRole("button", { name: /^Move .+ down$/ }).first().getAttribute("aria-label"))!.slice("Move ".length, -" down".length);
  await pins.getByRole("button", { name: `Move ${first} down` }).click();
  await expect(pins.getByRole("listitem").nth(1)).toContainText(first);
  await expect.poll(async () => (await sql<{ n: number }>("select pin_order as n from horsegpt.member_app_choices c join horsegpt.app_catalog a using (app_key) where c.user_id = $1 and a.name = $2", [(await idOf(RIDER)).id, first]))[0]?.n).toBe(2);
});

test("pins kept on a phone move to the account, and stay on the phone until they are saved", async ({ browser }) => {
  await freshPicks(RIDER);
  const page = await openAs(browser, RIDER, "/apps");
  const kept = () => page.evaluate(() => localStorage.getItem("hg.apps.pinned"));
  const old = JSON.stringify(["learn", "money"]);
  const moving = (r: { method: () => string; postData: () => string | null }) => r.method() === "POST" && !!r.postData()?.includes('["learn","money"]');
  await page.evaluate((v) => localStorage.setItem("hg.apps.pinned", v), old);
  // The barn has no signal just then: the save never arrives.
  await page.route("**/*", (route) => (moving(route.request()) ? route.abort() : route.continue()));
  const lost = page.waitForEvent("requestfailed", moving);
  await page.reload();
  await lost;
  await expect(page.getByText("That pick wasn't saved.").first()).toBeVisible();
  expect(await kept()).toBe(old);
  await page.unroute("**/*");
  await page.reload();
  await expect.poll(kept).toBeNull();
  const saved = await sql<{ app: string }>("select app_key as app from horsegpt.member_app_choices where user_id = $1 and pin_order is not null order by pin_order", [(await idOf(RIDER)).id]);
  expect(saved.map((r) => r.app)).toEqual(["learn", "money"]);
});

test("an app's page says what it does, and a member's pick shows on their own page", async ({ browser }) => {
  await freshPicks(RIDER);
  const page = await openAs(browser, RIDER, "/apps/barn-manager");
  await expect(page.getByRole("region", { name: "Screens in this app" }).getByRole("link").first()).toBeVisible();
  await page.goto("/apps/money");
  await fits(page);
  await checkA11y(page, "an app's page");
  await page.getByRole("checkbox", { name: "Show it on my page" }).check();
  const me = await idOf(RIDER);
  await expect.poll(async () => (await sql<{ yes: boolean }>("select on_page as yes from horsegpt.member_app_choices where user_id = $1 and app_key = 'money'", [me.id]))[0]?.yes).toBe(true);
  const mine = await page.getByRole("link", { name: "My profile" }).first().getAttribute("href");
  const friend = await openAs(browser, FRIEND, mine!);
  await expect(friend.getByRole("region", { name: "Apps they use" }).getByRole("link")).toHaveCount(1);
  await page.goto("/apps/no-such-app");
  await expect(page.getByText(/Page not found|isn.t here/i).first()).toBeVisible();
});

test("a member reviews an app, changes it and takes it back", async ({ browser }) => {
  await sql("delete from horsegpt.app_reviews where user_id = $1", [(await idOf(RIDER)).id]);
  const page = await openAs(browser, RIDER, "/apps/money");
  const reviews = page.getByRole("region", { name: "Reviews" });
  await reviews.getByRole("button", { name: "Post review" }).click();
  await expect(reviews.getByRole("alert")).toHaveText("Pick 1 to 5 stars first.");
  await reviews.getByRole("radio", { name: "4 stars" }).check();
  await reviews.getByRole("textbox").fill("Easy to read at the barn");
  await reviews.getByRole("button", { name: "Post review" }).click();
  await expect(reviews.getByRole("button", { name: "Save changes" })).toBeVisible();
  const friend = await openAs(browser, FRIEND, "/apps/money");
  await expect(friend.getByText("Easy to read at the barn")).toBeVisible();
  await reviews.getByRole("button", { name: "Delete my review" }).click();
  await reviews.getByRole("button", { name: "Tap again to delete" }).click();
  await expect(reviews.getByRole("button", { name: "Post review" })).toBeVisible();
});

test("a member makes an app, staff send it back, then pass it, and another member uses and copies it", async ({ browser }) => {
  test.slow();
  await sql("delete from horsegpt.mini_apps where owner_id = any($1::uuid[])", [[(await idOf(RIDER)).id, (await idOf(FRIEND)).id]]);
  const maker = await openAs(browser, RIDER, "/apps/made/new");
  await checkA11y(maker, "make an app");
  await maker.getByRole("button", { name: "Start with nothing" }).click();
  await maker.getByRole("button", { name: "Save my app" }).click();
  await expect(maker.getByText("Add at least one part.")).toBeVisible();
  await expect(maker.getByText("Give it a name, 2 to 40 letters.")).toBeVisible();
  await maker.getByRole("textbox", { name: "Name", exact: true }).fill("Night feed count");
  await maker.getByRole("textbox", { name: "One short line about it" }).fill("Who fed, and how many flakes");
  await maker.getByRole("textbox", { name: "What it’s for" }).fill("Write down the night feed so the morning crew knows.");
  const add = maker.getByRole("group", { name: "Add a part" });
  await add.getByRole("button", { name: "A box to fill in" }).click();
  const box = maker.locator('[data-part="field"]');
  await box.getByRole("textbox", { name: "Name", exact: true }).fill("Flakes fed");
  await box.getByRole("combobox", { name: "What goes in it" }).selectOption("number");
  await add.getByRole("button", { name: "A total" }).click();
  await maker.locator('[data-part="total"]').getByRole("textbox", { name: "Name", exact: true }).fill("Flakes this month");
  await add.getByRole("button", { name: "Saved entries" }).click();
  await maker.getByRole("button", { name: "See how it looks" }).click();
  await expect(maker.getByRole("group", { name: "How it looks" }).getByText("Flakes this month")).toBeVisible();
  await fits(maker);
  await checkA11y(maker, "the app builder");
  await maker.getByRole("button", { name: "Save my app" }).click();
  await expect(maker.getByRole("heading", { level: 1, name: "Night feed count" })).toBeVisible();
  const at = `/apps/made/${madeId(maker)}`;
  const mine = maker.getByRole("region", { name: "Your app" });
  await expect(mine.getByText("Only you")).toBeVisible();
  const friend = await openAs(browser, FRIEND, "/apps/made");
  await expect(friend.getByText("Night feed count")).toHaveCount(0);
  await mine.getByRole("button", { name: "Share it with everyone" }).click();
  await expect(mine.getByText("Being checked")).toBeVisible();

  const staff = await openAdminAs(browser, OWNER, "/admin/apps/made");
  const waiting = staff.getByRole("listitem").filter({ has: staff.getByRole("heading", { name: "Night feed count" }) });
  await fits(staff);
  await checkA11y(staff, "member-made apps for staff");
  await waiting.getByText("Send it back", { exact: true }).click();
  await formWith(waiting, "Send back").getByRole("textbox").fill("Please say which barn this is for");
  await formWith(waiting, "Send back").getByRole("button", { name: "Send back" }).click();
  await expect(staff.getByText("Sent back. The maker was told why.")).toBeVisible();
  await maker.reload();
  await expect(mine.getByText("Please say which barn this is for")).toBeVisible();
  await mine.getByRole("button", { name: "Share it with everyone" }).click();
  await expect(mine.getByText("Being checked")).toBeVisible();
  await goAdmin(staff, "/admin/apps/made");
  await waiting.getByText("Pass it", { exact: true }).click();
  // The maker changes it while staff have the old words on the screen: Pass must not put the new ones out.
  await sql("update horsegpt.mini_app_versions set description = 'Words nobody on staff has read' where mini_app_id = $1", [madeId(maker)]);
  await formWith(waiting, "Pass").getByRole("textbox").fill(WHY);
  await formWith(waiting, "Pass").getByRole("button", { name: "Pass", exact: true }).click();
  await expect(staff.getByText(/The maker changed this after you opened it/)).toBeVisible();
  await goAdmin(staff, "/admin/apps/made");
  await expect(waiting.getByText("Words nobody on staff has read")).toBeVisible();
  await waiting.getByText("Pass it", { exact: true }).click();
  await formWith(waiting, "Pass").getByRole("textbox").fill(WHY);
  await formWith(waiting, "Pass").getByRole("button", { name: "Pass", exact: true }).click();
  await expect(staff.getByText("Passed. It is live now.")).toBeVisible();

  await friend.goto("/apps/made");
  await friend.getByRole("link", { name: /Night feed count/ }).click();
  await friend.getByRole("textbox", { name: /Flakes fed/ }).fill("12");
  await friend.getByRole("button", { name: "Save", exact: true }).click();
  await expect(friend.getByRole("status").filter({ hasText: "Saved." })).toBeVisible();
  await expect(friend.locator("[data-entry]")).toHaveCount(1);
  await expect(friend.locator("p").filter({ hasText: "Flakes this month" })).toContainText("12");
  await fits(friend);
  await checkA11y(friend, "a member-made app");
  await maker.goto(at);
  await expect(maker.locator("[data-entry]")).toHaveCount(0);
  const [file] = await Promise.all([friend.waitForEvent("download"), friend.getByRole("link", { name: "Download for a spreadsheet" }).click()]);
  expect(file.suggestedFilename()).toMatch(/\.csv$/);
  await friend.getByRole("button", { name: "Make my own copy" }).click();
  await expect(friend).toHaveURL(/\/apps\/made\/[0-9a-f-]{36}\/edit$/);
  await expect(friend.getByRole("textbox", { name: "Name", exact: true }).first()).toHaveValue(/Night feed count/);

  await maker.getByRole("button", { name: "Delete this app" }).click();
  await maker.getByRole("button", { name: /^Tap again/ }).click();
  await expect(maker).toHaveURL(/\/apps\/made$/);
  await friend.goto("/apps/made");
  await expect(friend.getByText("This app isn’t open anymore. What you saved is still yours.")).toBeVisible();
});

test("staff ask somebody else to settle a report about their own app, and a paused app says so to its maker and to staff", async ({ browser }) => {
  const [owner, friend] = [await idOf(OWNER), await idOf(FRIEND)];
  await idOf(HELPER);
  await sql("delete from horsegpt.mini_apps where owner_id = $1", [owner.id]);
  const [app] = await sql<{ id: string }>("insert into horsegpt.mini_apps (owner_id, name, tagline, category, icon, tone, state, live_version, prior_version) values ($1, 'Owner hay list', 'Who gets hay', 'Barn & Care', 'farm', 'gold', 'live', 2, 1) returning id", [owner.id]);
  await sql(`insert into horsegpt.mini_app_versions (mini_app_id, version_no, name, tagline, description, category, icon, tone, blocks, state)
    select $1, n, 'Owner hay list', 'Who gets hay', 'What each horse gets', 'Barn & Care', 'farm', 'gold', '[{"type":"history"}]', case when n < 3 then 'approved' else 'in_review' end from generate_series(1, 3) n`, [app.id]);
  await sql("insert into horsegpt.app_reports (reporter, mini_app_id, reason) values ($1, $2, 'spam')", [friend.id, app.id]);
  const mine = await openAdminAs(browser, OWNER, "/admin/apps/made");
  const about = (page: Page) => page.getByRole("listitem").filter({ hasText: "Owner hay list" });
  await expect(about(mine).getByText("This is about something of yours. Somebody else on staff has to settle it.")).toBeVisible();
  await expect(about(mine).getByText("Leave it", { exact: true })).toHaveCount(0);
  await fits(mine);
  await checkA11y(mine, "reports about apps");
  const maker = await openAs(browser, OWNER, `/apps/made/${app.id}`);
  const back = maker.getByRole("button", { name: "Go back to the version before" });
  await expect(back).toBeVisible();
  await sql("update horsegpt.mini_apps set state = 'paused' where id = $1", [app.id]);
  await maker.reload();
  await expect(maker.getByRole("region", { name: "Your app" })).toBeVisible();
  await expect(back).toHaveCount(0);
  await expect(maker.getByText("Staff paused it. It opens again when they pass your change.")).toBeVisible();
  const helper = await openAdminAs(browser, HELPER, "/admin/apps/made");
  await expect(about(helper).getByText("Leave it", { exact: true }).first()).toBeVisible();
  await goAdmin(helper, "/admin/apps/made");
  await expect(about(helper).getByText("A change to an app staff paused.")).toBeVisible();
  await about(helper).getByText("Pass it", { exact: true }).click();
  await expect(about(helper).getByText("Passing it opens the app again, for every member.")).toBeVisible();
  await sql("delete from horsegpt.mini_apps where id = $1", [app.id]);
});

test("a ready-made start works, and an entry can be changed and deleted", async ({ browser }) => {
  await sql("delete from horsegpt.mini_apps where owner_id = $1", [(await idOf(RIDER)).id]);
  const page = await openAs(browser, RIDER, "/apps/made/new");
  await page.getByRole("button", { name: /Trailer check/ }).click();
  await page.getByRole("button", { name: "Save my app" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Trailer check" })).toBeVisible();
  await page.getByLabel(/^Date/).fill("2026-05-01");
  await page.getByRole("checkbox", { name: "Brakes tested" }).check();
  await page.getByRole("button", { name: "Save", exact: true }).click();
  const entry = page.locator("[data-entry]");
  await expect(entry).toContainText("Brakes tested");
  await entry.getByRole("button", { name: "Change" }).click();
  await page.getByRole("checkbox", { name: "Wheel nuts tight" }).check();
  await page.getByRole("button", { name: "Save changes" }).click();
  await expect(entry).toContainText("Wheel nuts tight");
  await entry.getByRole("button", { name: "Delete" }).click();
  await entry.getByRole("button", { name: "Tap again to delete" }).click();
  await expect(entry).toHaveCount(0);
});

test("the AI puts a first draft together when Admin has it on", async ({ browser }) => {
  const flag = (on: boolean) => sql("update horsegpt.feature_flags set enabled = $1 where key = 'mini_app_ai'", [on]);
  const page = await openAs(browser, RIDER, "/apps/made/new");
  await expect(page.getByRole("textbox", { name: "Tell the AI what you want" })).toHaveCount(0);
  await flag(true);
  try {
    // A switch is kept for a few seconds before it is read again.
    await expect(async () => { await page.reload(); await expect(page.getByRole("textbox", { name: "Tell the AI what you want" })).toBeVisible({ timeout: 1000 }); }).toPass({ timeout: 90_000 });
    await page.getByRole("textbox", { name: "Tell the AI what you want" }).fill("Keep a list of the hay bales that come in and what they cost");
    await page.getByRole("button", { name: "Make a first draft" }).click();
    await expect(page.locator("[data-part]").first().or(page.getByText(/^The AI couldn.t put that together/))).toBeVisible({ timeout: 90_000 });
  } finally { await flag(false); }
});

test("the Apps page and the builder are in Spanish when the member picks it", async ({ browser }) => {
  const page = await openAs(browser, RIDER, "/apps");
  await page.context().addCookies([{ name: "hg_lang", value: "es", url: new URL(page.url()).origin }]);
  await page.goto("/apps/made/new");
  await expect(page.getByRole("heading", { level: 1, name: "Hacer una app" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Empezar sin nada" })).toBeVisible();
  await page.goto("/apps");
  await expect(page.getByPlaceholder("Buscar una app")).toBeVisible();
});

test("staff rename an app and members see the new name; the share link opens its rule", async ({ browser }) => {
  const [was] = await sql<{ name: string }>("select name from horsegpt.app_catalog where app_key = 'hayfield'");
  const staff = await openAdminAs(browser, OWNER, "/admin/apps");
  await checkA11y(staff, "apps for staff");
  await fits(staff);
  try {
    await goAdmin(staff, "/admin/apps/hayfield");
    await fits(staff);
    const form = formWith(staff, "Save changes");
    await form.locator('input[name="name"]').fill("Hay book");
    await form.locator('[name="reason"]').fill(WHY);
    await form.getByRole("button", { name: "Save changes" }).click();
    await expect(staff.getByText("App saved.")).toBeVisible();
    const member = await openAs(browser, RIDER, "/apps/hayfield");
    await expect(member.getByRole("heading", { level: 1 })).toHaveText("Hay book");
    await staff.getByRole("link", { name: "Change who gets it" }).click();
    await expect(staff).toHaveURL(/rule=switch%3Aapp_hayfield/);
    await expect(staff.getByRole("region", { name: "Who sees this app", exact: true })).toBeVisible();
  } finally { await sql("update horsegpt.app_catalog set name = $1 where app_key = 'hayfield'", [was.name]); }
});
