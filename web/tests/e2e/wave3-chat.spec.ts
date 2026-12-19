import { test, expect, type Page, type Browser } from "@playwright/test";
import pg from "pg";
import { randomUUID } from "node:crypto";
import { checkA11y, signUpMember, sql } from "./helpers";
// Days in the test barn's time zone (Chicago), not UTC: evening runs were a day ahead.
const chicagoYmd = (d: Date) => new Intl.DateTimeFormat("en-CA", { timeZone: "America/Chicago", year: "numeric", month: "2-digit", day: "2-digit" }).format(d);

// Chat-first shortcuts (Wave 3): one sentence in chat gives a button that opens an already-filled screen.
// Each message carries a "MOCKTOOL name {json}" marker so the stand-in model asks for that tool, like a real model would;
// the tool itself runs for real against the test database as the signed-in member (row security applies).
// The event, classes, draw and shifts are seeded straight in the test database (triggers off for those rows only).

const DB = process.env.TEST_DATABASE_URL ?? "postgresql://postgres:postgres@127.0.0.1:54322/postgres";
async function seed(fn: (q: (text: string, params?: unknown[]) => Promise<Record<string, unknown>[]>) => Promise<void>) {
  const c = new pg.Client({ connectionString: DB });
  await c.connect();
  try {
    await c.query("set session_replication_role = replica");
    await fn(async (text, params = []) => (await c.query(text, params)).rows);
  } finally { await c.end(); }
}
const day = (n: number) => chicagoYmd(new Date(Date.now() + n * 86_400_000));

type World = { tag: string; show: string; horse1: string; horse2: string; memberId: string; open4d: string; horseId: string; timerShift: string; gateShift: string; eventId: string };

async function makeWorld(page: Page): Promise<World> {
  const tag = `c${randomUUID().slice(0, 6)}`;
  const email = await signUpMember(page, "chatshort");
  const [{ id: memberId }] = await sql<{ id: string }>("select id from auth.users where email = $1", [email]);
  // This member asks chat more than the Free plan's 3 questions a day, so the test puts them on Starter (30 a day).
  await sql("insert into horsegpt.plan_grants (user_id, plan_slug, reason) values ($1, 'starter', 'e2e: chat shortcut tests') on conflict (user_id) do update set plan_slug = 'starter'", [memberId]);
  const owner = randomUUID();
  const show = `${tag}-barrel-bash`;
  const horse1 = `DASH ${tag.toUpperCase()}`;
  const horse2 = `RIO ${tag.toUpperCase()}`;
  let open4d = "", horseId = "", timerShift = "", gateShift = "", eventId = "";
  await seed(async (q) => {
    await q(`insert into auth.users (id, instance_id, aud, role, email, created_at, updated_at) values ($1, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', $2, now(), now())`,
      [owner, `owner-${tag}@example.test`]);
    const [ev] = await q(`insert into horsegpt.events (owner_id, name, slug, kind, starts_on, ends_on, venue, city, state, timezone, entries_close_at, status)
      values ($1, $2, $3, 'show', $4, $5, 'Cedar Draw Arena', 'Stephenville', 'TX', 'America/Chicago', now() + interval '3 days', 'published') returning id`,
      [owner, `${tag} Barrel Bash`, show, day(20), day(21)]);
    eventId = ev.id as string;
    const cls = await q(`insert into horsegpt.classes (event_id, name, kind, entry_fee_cents, office_fee_cents, division_count, sort, status, show_on_horsegpt) values
      ($1, 'Open 4D', '4d', 5000, 500, 4, 10, 'open', false), ($1, 'Youth 2D', 'youth', 2500, 0, 2, 20, 'open', false),
      ($1, 'Open 1D', 'open', 4000, 0, 1, 30, 'drawn', false) returning id, name`, [eventId]);
    open4d = cls.find((c) => c.name === "Open 4D")!.id as string;
    const one = cls.find((c) => c.name === "Open 1D")!.id as string;
    const [h1] = await q(`insert into horsegpt.animals (owner_id, name, visibility) values ($1, $2, 'members') returning id`, [memberId, horse1]);
    await q(`insert into horsegpt.animals (owner_id, name, visibility) values ($1, $2, 'members')`, [memberId, horse2]);
    horseId = h1.id as string;
    // The Open 1D draw: three runs; the member's is second, with a ride time 41 minutes from now.
    await q(`insert into horsegpt.entries (event_id, class_id, entrant_id, rider_name, horse_name, status, draw_position, back_number, ride_at) values
      ($1, $2, $3, 'Jo Barrel', 'FAST FRANK', 'checked_in', 1, '101', now() + interval '20 minutes'),
      ($1, $2, $4, 'Casey Rider', $5, 'checked_in', 2, '102', now() + interval '41 minutes'),
      ($1, $2, $3, 'Lee Quick', 'RED ROCKET', 'checked_in', 3, '103', now() + interval '60 minutes')`, [eventId, one, owner, memberId, horse1]);
    const shifts = await q(`insert into horsegpt.volunteer_shifts (event_id, role, starts_at, ends_at) values
      ($1, 'Gate help', ($2::date + time '07:00') at time zone 'America/Chicago', ($2::date + time '11:00') at time zone 'America/Chicago'),
      ($1, 'Timer', ($2::date + time '11:00') at time zone 'America/Chicago', ($2::date + time '15:00') at time zone 'America/Chicago') returning id, role`, [eventId, day(20)]);
    timerShift = shifts.find((s) => s.role === "Timer")!.id as string;
    gateShift = shifts.find((s) => s.role === "Gate help")!.id as string;
  });
  return { tag, show, horse1, horse2, memberId, open4d, horseId, timerShift, gateShift, eventId };
}

let page: Page;
let w: World;
test.describe.configure({ mode: "serial" });
test.beforeAll(async ({ browser }: { browser: Browser }, info) => {
  test.setTimeout(90_000);
  const ctx = await browser.newContext({ ...info.project.use, baseURL: process.env.BASE_URL ?? "http://localhost:3000" });
  page = await ctx.newPage();
  w = await makeWorld(page);
});
test.afterAll(async () => { await page?.context().close(); });

async function ask(text: string) {
  await page.goto("/chat");
  await page.getByLabel("Your question").fill(text);
  await page.getByRole("button", { name: "Send" }).click();
  await expect(page.getByText("Here is the button for that.")).toBeVisible({ timeout: 30_000 });
}

test("prefilled entry from the link: class, horse and rider are chosen; one tap sends it", async () => {
  await page.goto(`/events/${w.show}?class=${w.open4d}&horse=${w.horseId}#enter`);
  await expect(page.locator("#en-class")).toHaveValue(w.open4d);
  await expect(page.locator("#en-horse")).toHaveValue(w.horseId);
  await expect(page.locator("#en-rider")).toHaveValue("Casey Rider");
  await checkA11y(page, "prefilled entry");
  await page.getByRole("button", { name: "Send entry" }).click();
  await expect(page.getByText("Entry sent to the show office.")).toBeVisible();
  const rows = await sql<{ class_id: string; animal_id: string; rider_name: string; horse_name: string; status: string }>(
    "select class_id, animal_id, rider_name, horse_name, status from horsegpt.entries where entrant_id = $1 and class_id = $2", [w.memberId, w.open4d]);
  expect(rows).toEqual([{ class_id: w.open4d, animal_id: w.horseId, rider_name: "Casey Rider", horse_name: w.horse1, status: "pending" }]);
});

test("bad or foreign ids in the link are ignored", async () => {
  const stranger = randomUUID();
  await page.goto(`/events/${w.show}?class=${stranger}&horse=${stranger}#enter`);
  await expect(page.locator("#en-class")).toHaveValue("");
  await expect(page.locator("#en-horse")).not.toHaveValue(stranger);
  // The rider box is always filled from the member's stored profile (#170), whatever the link says.
  await expect(page.locator("#en-rider")).toHaveValue("Casey Rider");
  await page.goto(`/events/${w.show}?class=%27%3Cscript%3E&horse=nope&shift=zzz#enter`);
  await expect(page.locator("#en-class")).toHaveValue("");
  await expect(page.locator("#volunteer li[data-picked]")).toHaveCount(0);
});

test("shift link marks that shift and puts the cursor on its Take shift button", async () => {
  await page.goto(`/events/${w.show}?shift=${w.timerShift}#volunteer`);
  const picked = page.locator("#volunteer li[data-picked='true']");
  await expect(picked).toHaveCount(1);
  await expect(picked).toContainText("Timer");
  await expect(picked).toContainText("Picked in chat");
  await expect(picked.getByRole("button", { name: /Take shift.*Timer/ })).toBeFocused();
  await expect(page.locator("#volunteer li").filter({ hasText: "Gate help" })).not.toHaveAttribute("data-picked", "true");
  await checkA11y(page, "picked shift");
});

test("nomination link has the horse chosen", async () => {
  await page.goto(`/programs/bfa?horse=${w.horseId}#nominate`);
  await expect(page.getByLabel("Horse", { exact: true })).toHaveValue(w.horseId);
  await checkA11y(page, "prefilled nomination");
  await page.getByLabel("Year", { exact: true }).selectOption("2026");
  await page.getByRole("button", { name: "Save nomination" }).click();
  await expect(page.getByText(/Saved\. It's under Your nominations/)).toBeVisible();
  await page.goto("/programs/bfa?horse=" + randomUUID());
  await expect(page.getByLabel("Horse", { exact: true })).toHaveValue("");
});

test("nominating the same horse twice says so and keeps my picks", async () => {
  await page.goto(`/programs/bfa?horse=${w.horseId}#nominate`);
  await page.getByLabel("Year", { exact: true }).selectOption("2026");
  await page.getByRole("button", { name: "Save nomination" }).click();
  await expect(page.getByRole("alert").filter({ hasText: /already nominated/ })).toBeVisible();
  await expect(page.getByLabel("Horse", { exact: true })).toHaveValue(w.horseId);
  await expect(page.getByLabel("Year", { exact: true })).toHaveValue("2026");
});

test("chat: enter my horse in the open 4D gives one button that opens the filled form", async () => {
  // Use the other horse so the class is still open to enter (the first was entered above).
  await ask(`Enter my gelding ${w.horse2} in the open 4D at the ${w.tag} Barrel Bash MOCKTOOL prepare_entry {"event":"${w.tag} Barrel Bash","class_name":"open 4D","horse":"${w.horse2}"}`);
  const btn = page.getByRole("link", { name: `Enter ${w.horse2} in Open 4D ($50)` });
  await expect(btn).toBeVisible();
  await expect(btn).toHaveAttribute("href", new RegExp(`^/events/${w.show}\\?class=${w.open4d}&horse=[0-9a-f-]{36}#enter$`));
  await checkA11y(page, "chat entry button");
  await btn.click();
  await expect(page.locator("#en-class")).toHaveValue(w.open4d);
  await expect(page.locator("#en-horse")).not.toHaveValue(w.horseId);
  await expect(page.locator("#en-rider")).toHaveValue("Casey Rider");
  await page.getByRole("button", { name: "Send entry" }).click();
  await expect(page.getByText("Entry sent to the show office.")).toBeVisible();
});

test("chat: order of go answers from the live draw and follows the member", async () => {
  await ask(`When do I go in the open 1D at ${w.tag} Barrel Bash MOCKTOOL my_draw {"event":"${w.tag} Barrel Bash","class_name":"open 1D"}`);
  const btn = page.getByRole("link", { name: "Follow my run live" });
  await expect(btn).toHaveAttribute("href", `/events/${w.show}?follow=Casey%20Rider#live`);
  await btn.click();
  await expect(page.getByRole("heading", { name: "Live", level: 2 })).toBeVisible();
  await expect(page.locator("#live li").filter({ hasText: "Casey Rider" }).filter({ hasText: "Following" })).toBeVisible();
});

test("chat: find barrel races near a town lists the event, and past results when asked by name", async () => {
  await ask(`Find barrel races near Stephenville MOCKTOOL find_events {"place":"${w.tag}","state":"TX"}`);
  await expect(page.getByRole("link", { name: `${w.tag} Barrel Bash`, exact: true })).toHaveAttribute("href", `/events/${w.show}`);
  await ask(`Find barrel races SGP MOCKTOOL find_events {"place":"SGP","discipline":"barrel_racing"}`);
  await expect(page.getByRole("link", { name: "SGP Barrel Race (results)" })).toHaveAttribute("href", "/results/event/barrel/962");
});

test("chat: volunteering lists open shifts for the day and each button marks its shift", async () => {
  const dow = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"][new Date(`${day(20)}T12:00:00Z`).getUTCDay()];
  await ask(`Sign me up to volunteer ${dow} at ${w.tag} Barrel Bash MOCKTOOL open_shifts {"event":"${w.tag} Barrel Bash","day":"${dow}"}`);
  const btn = page.getByRole("link", { name: /^Take Timer, / });
  await expect(btn).toHaveAttribute("href", `/events/${w.show}?shift=${w.timerShift}#volunteer`);
  await btn.click();
  const picked = page.locator("#volunteer li[data-picked='true']");
  await expect(picked).toContainText("Timer");
  await picked.getByRole("button", { name: /Take shift.*Timer/ }).click();
  await expect(page.locator("#volunteer li").filter({ hasText: "Timer" })).toContainText("Your shift");
});

test("chat: nominate a horse gives a button with the horse chosen", async () => {
  await ask(`Nominate ${w.horse2} for Barrel Futurities MOCKTOOL prepare_nomination {"program":"Barrel Futurities","horse":"${w.horse2}"}`);
  const btn = page.getByRole("link", { name: `Nominate ${w.horse2} to Barrel Futurities of America` });
  await expect(btn).toBeVisible();
  await btn.click();
  await expect(page).toHaveURL(/\/programs\/bfa\?horse=[0-9a-f-]{36}#nominate/);
  await expect(page.getByLabel("Horse", { exact: true }).locator("option:checked")).toHaveText(w.horse2);
});

test("chat: NRHA pattern 1 opens the official pattern book entry; a barrel pattern opens the drawn one", async () => {
  await ask(`Show me NRHA pattern 1 MOCKTOOL find_pattern {"query":"NRHA pattern 1"}`);
  const btn = page.getByRole("link", { name: "NRHA official pattern book" });
  await expect(btn).toHaveAttribute("href", "/rules/patterns?o=nrha#official-h");
  await btn.click();
  await expect(page.locator("#official li").filter({ hasText: "NRHA reining patterns 1 to 18" })).toBeVisible();
  await expect(page.locator("#official li.border-gold")).toHaveCount(1);
  await checkA11y(page, "pattern book");
  await ask(`Show me the pole bending pattern MOCKTOOL find_pattern {"query":"pole bending"}`);
  await page.getByRole("link", { name: "Pole bending", exact: true }).click();
  await expect(page).toHaveURL(/\/rules\/patterns\?p=poles/);
  await expect(page.getByRole("heading", { name: "Pole bending", level: 2, exact: true })).toBeVisible();
});
