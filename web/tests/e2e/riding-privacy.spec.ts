import { test, expect, type Page } from "@playwright/test";
import { SEED_PARENT, SEED_TEEN } from "../fixtures/seed-parent";
import { signUpMember, sql } from "./helpers";
import { checkA11y, otherMember, shot, userId } from "./wave6-ride-helpers";

// Who gets to see a ride, a live link and a comment, through the screens. The database's own rules: supabase/test/rls_riding_app_*.mjs.

test.describe.configure({ timeout: 240_000 });
test.use({ actionTimeout: 45_000, navigationTimeout: 90_000 });
const slow = expect.configure({ timeout: 45_000 });

test("a ride saved without the who-can-see choice stays with the horse's people, even when new rides start as Everyone", async ({ page }) => {
  const me = await userId(await signUpMember(page, "extras"));
  await sql(`insert into horsegpt.ride_prefs (user_id, visibility) values ($1, 'public')`, [me]);
  await page.goto("/ride/fitness");
  await page.getByRole("button", { name: "I did this today" }).first().click();
  await slow(page.getByRole("status").filter({ hasText: "Nice work" })).toBeVisible();
  const rows = await sql<{ id: string; visibility: string }>(`select id, visibility from horsegpt.training_logs where rider_id = $1`, [me]);
  expect(rows.map((r) => r.visibility)).toEqual(["team"]);
  await page.goto(`/ride/${rows[0]!.id}`);
  await slow(page.locator("dl").getByText("My horse's people")).toBeVisible();
});

async function signIn(page: Page, who: { email: string; password: string }, next: string) {
  await page.goto(`/sign-in?next=${encodeURIComponent(next)}&method=email`);
  await page.getByLabel("Email").fill(who.email);
  await page.getByLabel("Password").fill(who.password);
  await page.getByRole("button", { name: "Sign in" }).click();
}

test("a linked parent sees that a young rider's live link is on, opens it, and it goes when the rider turns it off", async ({ page, browser }, info) => {
  const teen = await userId(SEED_TEEN.email);
  await sql(`update horsegpt.ride_live_links set stopped_at = now() where user_id = $1 and stopped_at is null`, [teen]);
  const list = page.getByRole("heading", { name: "Live links your young riders have on" });
  await signIn(page, SEED_PARENT, "/ride/safety");
  await slow(page.getByRole("heading", { name: "Rides I'm watching" })).toBeVisible();
  await expect(list).toHaveCount(0);

  const context = await browser.newContext();
  const rider = await context.newPage();
  await signIn(rider, SEED_TEEN, "/ride/safety");
  await rider.getByRole("button", { name: "Make a live link" }).click();
  await slow(rider.getByText("Your live link is on")).toBeVisible();
  await page.reload();
  await slow(list).toBeVisible();
  await checkA11y(page, "parent-links");
  await shot(page, info, "parent-links");
  await page.getByRole("link", { name: "See where they are" }).click();
  await slow(page).toHaveURL(/\/live\/[0-9a-f]{64}$/);
  await slow(page.getByText("Terry T.", { exact: false }).first()).toBeVisible();

  await sql(`update horsegpt.ride_live_links set stopped_at = now() where user_id = $1 and stopped_at is null`, [teen]);
  await page.goto("/ride/safety");
  await slow(page.getByRole("heading", { name: "Rides I'm watching" })).toBeVisible();
  await expect(list).toHaveCount(0);
  await context.close();
});

test("someone else's comment on my ride can be reported", async ({ page, browser }) => {
  const me = await userId(await signUpMember(page, "extras"));
  const other = await otherMember(browser, "Sample", "Talker");
  const [log] = await sql<{ id: string }>(`insert into horsegpt.training_logs (rider_id, kind, minutes, visibility) values ($1, 'ride', 20, 'public') returning id`, [me]);
  await sql(`insert into horsegpt.ride_comments (log_id, user_id, body) values ($1, $2, 'Nice loop')`, [log!.id, await userId(other.email)]);
  await page.goto(`/ride/${log!.id}`);
  await page.getByText("Report this comment by", { exact: false }).click();
  await page.getByRole("radio").first().check();
  await page.getByRole("button", { name: "Send report" }).click();
  await page.getByRole("button", { name: "Tap again to send the report" }).click();
  await slow(page.getByRole("status").filter({ hasText: "was sent" })).toBeVisible();
  expect(await sql(`select 1 from horsegpt.reports where reporter = $1 and target_kind = 'member'`, [me])).toHaveLength(1);
  await other.context.close();
});

test("a check-in that couldn't be closed stays on this phone, and closes on the next tap", async ({ page, context }) => {
  const me = await userId(await signUpMember(page, "extras"));
  const [row] = await sql<{ id: string }>(`insert into horsegpt_lockbox.safety_checkins (user_id, expected_back_at, watcher_ids) values ($1, now() + interval '1 day', array[gen_random_uuid()]) returning id`, [me]);
  const id = row!.id, busy = `e2e_busy_${id.replaceAll("-", "")}`;
  const [day] = await sql<{ back: string }>(`select to_char(now() + interval '1 day', 'YYYY-MM-DD"T"HH24:MI:SSOF":00"') back`);
  await context.addCookies([{ name: "hg_checkin", value: encodeURIComponent(`${id}|${day!.back}`), url: new URL(page.url()).origin }]);
  const status = async () => (await sql<{ status: string }>(`select status from horsegpt_lockbox.safety_checkins where id = $1`, [id]))[0]!.status;
  const done = page.getByRole("button", { name: "I'm back safe" });
  await page.goto("/ride/safety");
  await slow(done).toBeVisible();
  // For a moment the database can't save this one check-in, and no other.
  await sql(`alter table horsegpt_lockbox.safety_checkins add constraint ${busy} check (id <> '${id}' or status <> 'done') not valid`);
  try {
    await done.click();
    await slow(page.getByText("Your check-in is still on.")).toBeVisible();
    await page.reload();
    await slow(done).toBeVisible();
    expect(await status()).toBe("active");
  } finally { await sql(`alter table horsegpt_lockbox.safety_checkins drop constraint ${busy}`); }
  await done.click();
  await slow(page.getByRole("heading", { name: "Start a check-in" })).toBeVisible();
  expect(await status()).toBe("done");
});
