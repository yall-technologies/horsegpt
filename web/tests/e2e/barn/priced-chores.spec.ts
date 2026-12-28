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

/** A daily priced chore for the owner, at 9 AM at the barn, that started yesterday: its id and its planned dates by day from today. */
async function daily(r: SampleBarn, title: string) {
  const id = await priced(r, title, false);
  const days = await sql<{ n: number; t: string; words: string }>("select n, ((d + n + time '09:00') at time zone 'America/Chicago') t, to_char(d + n, 'Dy, Mon FMDD') words from (select (now() at time zone 'America/Chicago')::date d) x, generate_series(-1, 2) n order by n");
  await sql("update horsegpt.calendar_events set starts_at = $2, assignees = array[$3]::uuid[] where id = $1", [id, days[0]!.t, r.owner]);
  return { id, day: (n: number) => ({ at: new Date(days[n + 1]!.t).toISOString(), words: days[n + 1]!.words }) };
}
const marks = (id: string) => sql<{ at: string; status: string }>("select to_char(occurs_at at time zone 'UTC', 'YYYY-MM-DD\"T\"HH24:MI:SS\".000Z\"') at, status from horsegpt.calendar_occurrences where event_id = $1 order by 1", [id]);
async function moveToTomorrow(page: Page, id: string, title: string, today: string) {
  await page.goto(`/calendar?view=day&date=${today.slice(0, 10)}`);
  await page.getByRole("listitem").filter({ hasText: title }).getByRole("button", { name: /Move to/ }).first().click();
  await expect.poll(async () => (await sql("select 1 from horsegpt.calendar_occurrences where event_id = $1 and moved_to is not null", [id])).length).toBe(1);
}

test("a chore moved to the next day at the same time: both of that day can be done, in Barn and from the alert, and each is billed", async ({ owner: page, ranch }) => {
  const t = "Hand walk", { id, day } = await daily(ranch, t);
  await moveToTomorrow(page, id, t, day(0).at);
  const rows = page.getByRole("listitem").filter({ hasText: t }).filter({ hasText: `${day(1).words} at 9:00 AM` }), left = rows.getByRole("button", { name: `Mark done: ${t}` });
  await page.goto("/barn/team?tab=chores");
  await expect(left).toHaveCount(2);
  // The one that was planned for that day all along is done first.
  await rows.filter({ has: page.locator(`input[name="at"][value^="${day(1).at.slice(0, 16)}"]`) }).getByRole("button", { name: `Mark done: ${t}` }).click();
  await expect.poll(() => bills(ranch.barn, t)).toBe(1);
  await page.reload();
  await expect(left).toHaveCount(1);

  // The alert for that time is now about the one that was moved there, by its own planned date.
  await sql("insert into horsegpt.care_notifications (user_id, kind, channel, event_id, occurs_at, title, due_at, status) values ($1, 'care_due', 'app', $2, $3, $4, now(), 'due')", [ranch.owner, id, day(1).at, t]);
  await page.goto("/reminders");
  const alert = page.getByRole("listitem").filter({ has: page.getByRole("button", { name: `Dismiss: ${t}` }) });
  await expect(alert.getByRole("link", { name: t })).toHaveAttribute("href", new RegExp(encodeURIComponent(day(0).at).slice(0, 18)));
  await alert.getByRole("button", { name: /^Done/ }).click();
  await expect.poll(() => bills(ranch.barn, t)).toBe(2);
  expect(await marks(id)).toEqual([{ at: day(0).at, status: "done" }, { at: day(1).at, status: "done" }]);
});

test("this day and later, changed on a day that was moved: the plan keeps its planned day, the moved one stays moved, and every day is billed", async ({ owner: page, ranch }) => {
  const t = "Scrub the troughs", next = "Scrub all troughs", { id, day } = await daily(ranch, t);
  await moveToTomorrow(page, id, t, day(0).at);
  const now = await change(page, id, day(0).at, "from", next);
  expect(await sql("select to_char(starts_at at time zone 'UTC', 'YYYY-MM-DD\"T\"HH24:MI:SS\".000Z\"') at from horsegpt.calendar_events where id = $1", [now])).toEqual([{ at: day(0).at }]);
  expect((await sql<{ n: number }>("select count(*)::int n from horsegpt.calendar_occurrences where event_id = $1 and moved_to = $2", [now, day(1).at]))[0]!.n).toBe(1);
  for (const n of [0, 1]) { await page.goto(`/calendar/${now}?at=${encodeURIComponent(day(n).at)}`); await markDone(page); }
  expect(await bills(ranch.barn, next)).toBe(2);
});

test("the whole series changed in Barn, from a later day: it still starts on its own first day", async ({ owner: page, ranch }) => {
  const t = "Check the fence", next = "Check every fence", { id, day } = await daily(ranch, t);
  await page.goto("/barn/team?tab=chores");
  const row = page.getByRole("listitem").filter({ hasText: t }).filter({ hasText: `${day(1).words} at 9:00 AM` });
  await row.getByRole("button", { name: `Edit chore: ${t}` }).first().click();
  const form = page.getByRole("form", { name: `Edit ${t}` });
  await form.getByLabel("Every time it repeats").check();
  await form.getByLabel("Chore", { exact: true }).fill(next);
  await form.getByRole("button", { name: "Save for the whole series" }).click();
  await expect.poll(async () => (await sql("select title, to_char(starts_at at time zone 'UTC', 'YYYY-MM-DD\"T\"HH24:MI:SS\".000Z\"') at from horsegpt.calendar_events where id = $1", [id]))[0]).toEqual({ title: next, at: day(-1).at });
});

test("a daily chore made into one single day after a day was done: the new day can be done from its page, and both are billed", async ({ owner: page, ranch }) => {
  const t = "Air the tack room", { id, day } = await daily(ranch, t);
  await page.goto(`/calendar/${id}?at=${encodeURIComponent(day(0).at)}`);
  await markDone(page);
  await page.getByRole("button", { name: "Change", exact: true }).click();
  const sheet = page.getByRole("dialog");
  await sheet.getByLabel("Change which dates").selectOption({ value: "all" });
  await sheet.getByLabel("Day", { exact: true }).fill(day(2).at.slice(0, 10));
  await sheet.getByLabel("Repeats").selectOption({ value: "none" });
  await sheet.getByRole("button", { name: "Save changes" }).click();
  await expect(sheet).toBeHidden();
  await page.goto(`/calendar/${id}?at=${encodeURIComponent(day(2).at)}`);
  await markDone(page);
  expect(await bills(ranch.barn, t)).toBe(2);
  expect(await marks(id)).toEqual([{ at: day(0).at, status: "done" }, { at: day(2).at, status: "done" }]);
});

/** Opens Barn's form for one day of a chore and picks the whole series. */
async function editSeries(page: Page, t: string, words: string) {
  await page.goto("/barn/team?tab=chores");
  const row = page.getByRole("listitem").filter({ hasText: t }).filter({ hasText: words });
  await row.getByRole("button", { name: `Edit chore: ${t}` }).first().click();
  const form = page.getByRole("form", { name: `Edit ${t}` });
  await form.getByLabel("Every time it repeats").check();
  return form;
}
const planOf = async (id: string) => (await sql<{ day: string; freq: string; every: number; status: string }>("select (starts_at at time zone 'America/Chicago')::date::text as day, repeat_freq freq, repeat_interval every, status from horsegpt.calendar_events where id = $1", [id]))[0];

for (const allDay of [false, true]) test(`a daily chore${allDay ? " with no time" : ""} made into a single one in Barn, from a later day: it lands on that day, can be done there, and both days are billed`, async ({ owner: page, ranch }) => {
  const t = allDay ? "Oil the gates" : "Mow the lane", { id, day } = await daily(ranch, t);
  if (allDay) await sql("update horsegpt.calendar_events set all_day = true where id = $1", [id]);
  await page.goto(`/calendar/${id}?at=${encodeURIComponent(day(-1).at)}`);
  await markDone(page);
  const form = await editSeries(page, t, day(1).words), date = form.locator('input[name="date"]'), repeats = form.getByRole("combobox", { name: "Repeats" });
  await expect(form.getByLabel("First date")).toHaveValue(day(-1).at.slice(0, 10));
  await repeats.selectOption({ value: "none" });
  await expect(date).toHaveValue(day(1).at.slice(0, 10));
  await expect(form.getByLabel("Date", { exact: true })).toBeVisible();
  await repeats.selectOption({ value: "daily" });
  await expect(form.getByLabel("First date")).toHaveValue(day(-1).at.slice(0, 10));
  await repeats.selectOption({ value: "none" });
  await fitsScreen(page);
  await form.getByRole("button", { name: /^Save/ }).click();
  await expect.poll(() => planOf(id)).toEqual({ day: day(1).at.slice(0, 10), freq: "none", every: 1, status: "open" });
  await page.reload();
  await page.getByRole("listitem").filter({ hasText: t }).getByRole("button", { name: `Mark done: ${t}` }).click();
  await expect.poll(() => bills(ranch.barn, t)).toBe(2);
  // A date somebody typed stays, whatever they pick next to it.
  await page.reload();
  await page.getByRole("button", { name: `Edit chore: ${t}` }).first().click();
  await date.fill(day(2).at.slice(0, 10));
  for (const value of ["daily", "none"]) { await repeats.selectOption({ value }); await expect(date).toHaveValue(day(2).at.slice(0, 10)); }
});

test("a chore every 2 days or every month keeps that when only its name is changed in Barn", async ({ owner: page, ranch }) => {
  for (const [t, freq, every, words] of [["Turn the compost", "daily", 2, "Every 2 days"], ["Check the smoke alarms", "monthly", 1, "Every month"]] as const) {
    const { id, day } = await daily(ranch, t);
    await sql("update horsegpt.calendar_events set repeat_freq = $2, repeat_interval = $3 where id = $1", [id, freq, every]);
    const form = await editSeries(page, t, t);
    await expect(form.getByRole("combobox", { name: "Repeats" }).locator("option:checked")).toHaveText(words);
    await form.getByLabel("Chore", { exact: true }).fill(`${t} well`);
    await form.getByRole("button", { name: "Save for the whole series" }).click();
    await expect(page.getByText(`${t} well`).first()).toBeVisible();
    expect(await planOf(id)).toEqual({ day: day(-1).at.slice(0, 10), freq, every, status: "open" });
  }
});
