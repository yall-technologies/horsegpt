// A barn chore with a price stays that chore when one day of it is changed on the calendar or in Barn, and Done bills the client once, wherever it is tapped.
import { join } from "node:path";
import { checkA11y, expect, fitsScreen, sql, test } from "./kit";
import type { Page } from "@playwright/test";
import type { SampleBarn } from "../../fixtures/barn-seed";

test.describe.configure({ mode: "serial" });
test.use({ file: "priced-chores" });
const PHOTO = join(__dirname, "../../fixtures/horse-photo.jpg");
const DAY = 86_400_000;
const START = new Date(Date.now() - DAY);
START.setUTCHours(17, 0, 0, 0);
const at = (days: number) => new Date(START.getTime() + days * DAY).toISOString();

async function priced(r: SampleBarn, title: string, photo: boolean) {
  const [e] = await sql<{ id: string }>("insert into horsegpt.calendar_events (barn_id, area_code, kind, title, starts_at, tz, visibility, created_by, repeat_freq) values ($1, 'barn', 'chore', $2, $3, 'America/Chicago', 'shared', $4, 'daily') returning id", [r.barn, title, at(0), r.owner]);
  await sql("insert into horsegpt.chore_details (barn_id, event_id, client_user_id, charge_cents, needs_photo, created_by) values ($1, $2, $3, 1850, $4, $5)", [r.barn, e!.id, r.boarder, photo, r.owner]);
  return e!.id;
}
const kept = (id: string) => sql<{ cents: number; client: string; photo: boolean }>("select charge_cents::int cents, client_user_id client, needs_photo photo from horsegpt.chore_details where event_id = $1", [id]);
const bills = async (barn: string, title: string) => (await sql<{ n: number }>("select count(*)::int n from horsegpt.barn_charges where barn_id = $1 and description = $2 and cents = 1850", [barn, title]))[0]!.n;

async function markDone(page: Page) {
  await page.getByRole("button", { name: "Mark done" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Mark done" }).click();
  await expect(page.getByRole("button", { name: "Not done after all" })).toBeVisible();
}

/** Changes the name of one date on its own calendar page, and gives back the item that now holds that date. */
async function change(page: Page, id: string, when: string, scope: string, title: string) {
  await page.goto(`/calendar/${id}?at=${encodeURIComponent(when)}`);
  await page.getByRole("button", { name: "Change", exact: true }).click();
  const sheet = page.getByRole("dialog");
  await sheet.getByLabel("Change which dates").selectOption({ value: scope });
  await sheet.getByLabel("What is it").fill(title);
  await sheet.getByRole("button", { name: "Save changes" }).click();
  await expect(page.getByRole("heading", { level: 1, name: title })).toBeVisible();
  const now = /\/calendar\/([0-9a-f-]{36})/.exec(page.url())![1]!;
  expect(now).not.toBe(id);
  return now;
}

for (const [scope, words, days] of [["one", "only this day", 1], ["from", "this day and later", 2]] as const)
  test(`changed on the calendar, ${words}: it still asks for the photo and bills the client`, async ({ owner: page, ranch }) => {
    const title = `Deep clean stalls, ${words}`;
    const now = await change(page, await priced(ranch, "Deep clean stalls", true), at(days), scope, title);
    expect(await kept(now)).toEqual([{ cents: 1850, client: ranch.boarder, photo: true }]);

    await page.getByRole("button", { name: "Mark done" }).click();
    await page.getByRole("dialog").getByRole("button", { name: "Mark done" }).click();
    await expect(page.getByText(/needs a photo when it is done\. Mark it done in Barn/).first()).toBeVisible();
    expect(await bills(ranch.barn, title)).toBe(0);
    await fitsScreen(page);

    await page.goto("/barn/team?tab=chores");
    const card = page.getByRole("listitem").filter({ hasText: title }).first();
    await card.getByRole("button", { name: `Done: ${title}` }).click();
    const sheet = page.getByRole("dialog");
    await sheet.locator('input[type="file"]').setInputFiles(PHOTO);
    await expect(sheet.getByText("horse-photo.jpg")).toBeVisible();
    await sheet.getByRole("button", { name: "Mark it done" }).click();
    await expect(card.getByText("Done", { exact: true })).toBeVisible();
    await expect(card.getByRole("img", { name: `Photo of ${title}` })).toBeVisible();
    expect(await bills(ranch.barn, title)).toBe(1);
    await page.goto("/barn/charges");
    await expect(page.getByText(title).first()).toBeVisible();
    await expect(page.getByText("$18.50").first()).toBeVisible();
    await checkA11y(page, `priced-chore-${scope}`);
    await fitsScreen(page);
  });

test("changed in Barn for one day only: the price goes along", async ({ owner: page, ranch }) => {
  await priced(ranch, "Scrub the wash rack", false);
  await page.goto("/barn/team?tab=chores");
  await page.getByRole("button", { name: "Edit chore: Scrub the wash rack" }).first().click();
  const form = page.getByRole("form", { name: "Edit Scrub the wash rack" });
  await form.getByLabel("Chore").fill("Scrub the wash rack, twice");
  await form.getByRole("button", { name: "Save for this day only" }).click();
  await expect(page.getByText(/Changed for that day only/).first()).toBeVisible();
  const [e] = await sql<{ id: string }>("select id from horsegpt.calendar_events where barn_id = $1 and title = 'Scrub the wash rack, twice'", [ranch.barn]);
  expect(await kept(e!.id)).toEqual([{ cents: 1850, client: ranch.boarder, photo: false }]);
  // The day it took the place of has no buttons left to tick it off as well.
  await page.reload();
  const old = page.getByRole("listitem").filter({ has: page.getByRole("heading", { name: "Scrub the wash rack", exact: true }) }).filter({ hasText: "Skipped" });
  await expect(old).toHaveCount(1);
  await expect(old.getByRole("button", { name: /^(Take this chore|Mark done|Edit chore)/ })).toHaveCount(0);
});

test("Done on the calendar bills the client once, and taking it back takes the charge back", async ({ owner: page, ranch }) => {
  const id = await priced(ranch, "Hold for the vet", false);
  await page.goto(`/calendar/${id}?at=${encodeURIComponent(at(1))}`);
  await markDone(page);
  expect(await bills(ranch.barn, "Hold for the vet")).toBe(1);
  await page.getByRole("button", { name: "Not done after all" }).click();
  await expect(page.getByRole("button", { name: "Mark done" })).toBeVisible();
  expect(await bills(ranch.barn, "Hold for the vet")).toBe(0);
  await markDone(page);
  expect(await bills(ranch.barn, "Hold for the vet")).toBe(1);
});

test("the old page of a day that was changed on its own leads to the item in its place, and can't bill the day again", async ({ owner: page, ranch }) => {
  const id = await priced(ranch, "Rake the arena", false), old = `/calendar/${id}?at=${encodeURIComponent(at(1))}`;
  const now = await change(page, id, at(1), "one", "Rake the arena twice");
  await markDone(page);
  await page.goto(old);
  await expect(page.getByText("Skipped", { exact: true }).first()).toBeVisible();
  await expect(page.getByRole("button", { name: /^(Not done after all|Mark done)$/ })).toHaveCount(0);
  await checkA11y(page, "replaced-day");
  await fitsScreen(page);
  await page.getByRole("link", { name: "Open the one in its place" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Rake the arena twice" })).toBeVisible();
  expect(page.url()).toContain(now);
  expect(await bills(ranch.barn, "Rake the arena twice")).toBe(1);

  // Once that item is taken off the calendar, the day can be put back.
  await page.getByRole("button", { name: "Remove", exact: true }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Remove it" }).click();
  await expect(page.getByRole("button", { name: "Put it back" })).toBeVisible();
  await page.goto(old);
  await page.getByRole("button", { name: "Not done after all" }).click();
  await markDone(page);
  expect([await bills(ranch.barn, "Rake the arena"), await bills(ranch.barn, "Rake the arena twice")]).toEqual([0, 1]);
});

test("an evening chore that is moved from 5 PM to 7 PM after it was done bills that evening once, on that day", async ({ owner: page, ranch }) => {
  const [e] = await sql<{ first: string; ymd: string }>("select ((now() at time zone 'America/Chicago')::date - 1 + time '17:00') at time zone 'America/Chicago' as first, ((now() at time zone 'America/Chicago')::date - 1)::text ymd");
  const first = new Date(e!.first).toISOString(), id = await priced(ranch, "Evening feed", false);
  await sql("update horsegpt.calendar_events set starts_at = $2 where id = $1", [id, first]);
  await page.goto(`/calendar/${id}?at=${encodeURIComponent(first)}`);
  await markDone(page);
  await page.getByRole("button", { name: "Change", exact: true }).click();
  const sheet = page.getByRole("dialog");
  await sheet.getByLabel("Change which dates").selectOption({ value: "all" });
  await sheet.getByLabel(/^Time/).first().fill("19:00");
  await sheet.getByRole("button", { name: "Save changes" }).click();
  await expect(page.getByText(/7:00 PM/).first()).toBeVisible();
  if (await page.getByRole("button", { name: "Mark done" }).count()) await markDone(page);
  expect(await sql("select on_date::text d from horsegpt.barn_charges where from_id = $1", [id])).toEqual([{ d: e!.ymd }]);
});
