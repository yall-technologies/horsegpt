import { test, expect, type Page, type Browser } from "@playwright/test";
import pg from "pg";
import { randomUUID } from "node:crypto";
import { checkA11y, signUpMember, sql } from "./helpers";
// Days in the test barn's time zone (Chicago), not UTC: evening runs were a day ahead.
const chicagoYmd = (d: Date) => new Intl.DateTimeFormat("en-CA", { timeZone: "America/Chicago", year: "numeric", month: "2-digit", day: "2-digit" }).format(d);

// Member side of events (Wave 3): find, open, enter, pay link, scratch, stalls, volunteer, live board, show-day plan,
// health papers, flyer import, gate pass, spectators, race entries.
// The organizer screens belong to another builder, so the event, its classes and shifts are seeded straight in the
// test database as an event owner made here (triggers off for those seed rows only; the member's own actions go
// through the app and the database's normal checks).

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

type World = { tag: string; show: string; race: string; horse1: string; horse2: string; memberId: string };

async function makeWorld(page: Page): Promise<World> {
  const tag = `t${randomUUID().slice(0, 6)}`;
  const email = await signUpMember(page, "events");
  const [{ id: memberId }] = await sql<{ id: string }>("select id from auth.users where email = $1", [email]);
  const owner = randomUUID();
  const show = `${tag}-spring-classic`;
  const race = `${tag}-sooner-trials`;
  const horse1 = `DASH ${tag.toUpperCase()}`;
  const horse2 = `RIO ${tag.toUpperCase()}`;
  await seed(async (q) => {
    await q(`insert into auth.users (id, instance_id, aud, role, email, created_at, updated_at) values ($1, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', $2, now(), now())`,
      [owner, `owner-${tag}@example.test`]);
    const [ev] = await q(`insert into horsegpt.events (owner_id, name, slug, kind, starts_on, ends_on, venue, city, state, lat, lng, timezone, entries_close_at, status,
        about, payment_link, contact, added_money_cents, arena_status, arena_note, arena_status_at)
      values ($1, $2, $3, 'show', $4, $5, 'Cedar Draw Arena', 'Weatherford', 'TX', 32.759, -97.797, 'America/Chicago', now() + interval '3 days', 'published',
        'Two-day open show with barrels and poles.', 'https://example.org/pay-entries', 'Show office 817-555-0100', 150000, 'running_late', 'About 20 minutes behind', now())
      returning id`, [owner, `${tag} Spring Classic`, show, day(20), day(21)]);
    const e = ev.id as string;
    await q(`insert into horsegpt.classes (event_id, name, kind, entry_fee_cents, office_fee_cents, added_money_cents, payback_pct, places_paid, division_count, sort, starts_at, status, show_on_horsegpt)
      values ($1, 'Open 4D', '4d', 5000, 500, 100000, 80, 8, 4, 10, ($2::date + time '10:00') at time zone 'America/Chicago', 'open', false),
             ($1, 'Youth 2D', '2d', 2500, 0, 0, null, null, 2, 20, null, 'open', false),
             ($1, 'Saturday Open', 'open', 4000, 0, 0, null, null, 1, 30, now(), 'running', true)`, [e, day(20)]);
    const [live] = await q(`select id from horsegpt.classes where event_id = $1 and name = 'Saturday Open'`, [e]);
    await q(`insert into horsegpt.event_extras (event_id, kind, label, price_cents, per_night, qty_available, sort)
      values ($1, 'stall', 'Stall', 3500, true, 40, 10), ($1, 'rv', 'RV hookup', 4000, true, 12, 20), ($1, 'sidepot', 'Open sidepot', 2000, false, null, 30)`, [e]);
    await q(`insert into horsegpt.event_schedule (event_id, starts_at, label, arena) values ($1, ($2::date + time '08:00') at time zone 'America/Chicago', 'Exhibitions', 'Main arena')`, [e, day(20)]);
    await q(`insert into horsegpt.event_sponsors (event_id, name, level, thanks_text) values ($1, 'Cedar Feed Store', 'Gold', 'Thanks for the added money!')`, [e]);
    await q(`insert into horsegpt.volunteer_shifts (event_id, role, starts_at, ends_at) values
      ($1, 'Gate help', ($2::date + time '07:00') at time zone 'America/Chicago', ($2::date + time '11:00') at time zone 'America/Chicago'),
      ($1, 'Timer', ($2::date + time '11:00') at time zone 'America/Chicago', ($2::date + time '15:00') at time zone 'America/Chicago')`, [e, day(20)]);
    await q(`insert into horsegpt.entries (event_id, class_id, entrant_id, rider_name, horse_name, status, draw_position, back_number) values
      ($1, $2, $3, 'Jo Barrel', 'FAST FRANK', 'checked_in', 1, '101'), ($1, $2, $3, 'Sam Fast', 'BLUE BOON', 'checked_in', 2, '102'),
      ($1, $2, $3, 'Lee Quick', 'RED ROCKET', 'checked_in', 3, '103')`, [e, live.id, owner]);
    const [first] = await q(`select id from horsegpt.entries where class_id = $1 and draw_position = 1`, [live.id]);
    await q(`insert into horsegpt.results (event_id, class_id, entry_id, place, time_seconds, time_text, run_order, horse_name, rider_name, status)
      values ($1, $2, $3, 1, 15.123, '15.123', 1, 'FAST FRANK', 'Jo Barrel', 'unofficial')`, [e, live.id, first.id]);
    await q(`insert into horsegpt.event_updates (event_id, kind, message, created_by) values ($1, 'running_late', 'About 20 minutes behind', $2)`, [e, owner]);
    const [rc] = await q(`insert into horsegpt.events (owner_id, name, slug, kind, starts_on, city, state, entries_close_at, status)
      values ($1, $2, $3, 'race', $4, 'Ada', 'OK', now() + interval '2 days', 'published') returning id`, [owner, `${tag} Sooner Futurity Trials`, race, day(9)]);
    await q(`insert into horsegpt.classes (event_id, name, kind, entry_fee_cents, sort) values ($1, '350 yd Futurity Trial', 'race', 75000, 10)`, [rc.id]);
    // The member's horses and their papers (care records in the Travel area).
    const [h1] = await q(`insert into horsegpt.animals (owner_id, name, visibility) values ($1, $2, 'members') returning id`, [memberId, horse1]);
    await q(`insert into horsegpt.animals (owner_id, name, visibility) values ($1, $2, 'members')`, [memberId, horse2]);
    await q(`insert into horsegpt.care_records (animal_id, area_code, kind, occurred_on, created_by, details) values ($1, 'travel', 'coggins', $2, $3, '{"result":"Negative"}'), ($1, 'travel', 'health_certificate', $4, $3, '{}')`,
      [h1.id, day(-90), memberId, day(-15)]);
  });
  return { tag, show, race, horse1, horse2, memberId };
}

let page: Page;
let w: World;
test.describe.configure({ mode: "serial" });
test.beforeAll(async ({ browser }: { browser: Browser }, info) => {
  test.setTimeout(90_000);
  const project = info.project.use;
  const ctx = await browser.newContext({ ...project, baseURL: process.env.BASE_URL ?? "http://localhost:3000" });
  page = await ctx.newPage();
  w = await makeWorld(page);
});
test.afterAll(async () => { await page?.context().close(); });

test("find an event: closing soon, text + state search, map, past results", async () => {
  await page.goto("/events");
  await expect(page.getByRole("heading", { name: "Events", level: 1 })).toBeVisible();
  await checkA11y(page, "events finder");
  await page.getByLabel("Event, venue or town").fill(w.tag);
  await page.getByRole("button", { name: "Find events" }).click();
  const closing = page.getByRole("status").filter({ hasText: "Entries closing soon" });
  await expect(closing.getByRole("link", { name: `${w.tag} Spring Classic` })).toBeVisible();
  await expect(closing).toContainText(`${w.tag} Sooner Futurity Trials (race)`);
  await page.getByLabel("State").selectOption("TX");
  await page.getByRole("button", { name: "Find events" }).click();
  await expect(page).toHaveURL(/state=TX/);
  await expect(page.getByRole("heading", { name: "1 event found" })).toBeVisible();
  await expect(page.getByRole("link", { name: `${w.tag} Spring Classic` }).last()).toBeVisible();
  await expect(page.getByRole("link", { name: `${w.tag} Sooner Futurity Trials` })).toHaveCount(0);

  await page.getByRole("link", { name: "Map" }).click();
  await expect(page.getByRole("heading", { name: "Events on the map" })).toBeVisible();
  await expect(page.getByRole("link", { name: new RegExp(`Open map for ${w.tag} Spring Classic`) })).toHaveAttribute("href", /openstreetmap\.org/);

  await page.goto("/events?view=past&q=SGP");
  await expect(page.getByRole("link", { name: "SGP Barrel Race" })).toHaveAttribute("href", "/results/event/barrel/962");
  await checkA11y(page, "past results");
});

test("open an event: show bill, schedule, sponsors, live arena status", async () => {
  await page.goto(`/events/${w.show}`);
  await expect(page.getByRole("heading", { name: `${w.tag} Spring Classic`, level: 1 })).toBeVisible();
  const bill = page.locator("#bill");
  await expect(bill.getByRole("heading", { name: "Open 4D" })).toBeVisible();
  await expect(bill).toContainText("Entry $50 (includes $5 office charge) · $1,000 added · 80% payback · pays 8 places · 4D");
  await expect(bill).toContainText("Exhibitions · Main arena");
  await expect(page.getByText("Cedar Feed Store")).toBeVisible();
  await expect(page.getByText(/Arena: Running late\. About 20 minutes behind/)).toBeVisible();
  await checkA11y(page, "event page");
});

test("enter a class with my own horse, see the total and the organizer's pay link", async () => {
  await page.goto(`/events/${w.show}#enter`);
  await page.locator("#en-class").selectOption({ label: "Open 4D · $50" });
  await expect(page.locator("#en-horse")).toHaveValue(/[0-9a-f-]{36}/);
  await page.locator("#en-rider").fill("Casey Rider");
  await page.getByRole("button", { name: "Send entry" }).click();
  await expect(page.getByText("Entry sent to the show office.")).toBeVisible();
  const mine = page.locator("#enter li").filter({ hasText: `Open 4D · ${w.horse1}` });
  await expect(mine).toContainText("Sent, waiting for the office");
  await expect(page.getByTestId("total-owed")).toHaveText("$50");
  await expect(page.getByText("HorseGPT doesn't take card payments.")).toBeVisible();
  await expect(page.getByRole("link", { name: /Pay the organizer/ })).toHaveAttribute("href", "https://example.org/pay-entries");
  const [row] = await sql<{ status: string; fee_cents: string; horse_name: string }>("select status, fee_cents, horse_name from horsegpt.entries where entrant_id = $1", [w.memberId]);
  // The office's check-in, draw and live board read entries.horse_name, so a horse picked from the list must be named there too.
  expect(row).toEqual({ status: "pending", fee_cents: "5000", horse_name: w.horse1 });
});

test("book a stall and add a sidepot: the total follows", async () => {
  await page.goto(`/events/${w.show}#stalls`);
  await page.locator("#st-extra").selectOption({ label: "Stall" });
  await page.getByRole("button", { name: "Ask for it" }).click();
  await expect(page.getByText("Request sent. The office confirms it")).toBeVisible();
  await expect(page.getByRole("list", { name: "Your stall and RV bookings" })).toContainText("Asked for");
  await expect(page.getByTestId("total-owed")).toHaveText("$85");
  await page.locator("#ex-extra").selectOption({ label: "Open sidepot · $20" });
  await page.getByRole("button", { name: "Add to my total" }).click();
  await expect(page.getByTestId("total-owed")).toHaveText("$105");
});

test("add a second class and scratch it; change a rider", async () => {
  await page.goto(`/events/${w.show}#enter`);
  await page.locator("#en-class").selectOption({ label: "Youth 2D · $25" });
  await page.getByRole("button", { name: "Send entry" }).click();
  await expect(page.getByTestId("total-owed")).toHaveText("$130");
  await page.getByRole("button", { name: new RegExp(`Scratch.*Youth 2D with ${w.horse1}`) }).click();
  await expect(page.locator("#enter li").filter({ hasText: "Youth 2D" })).toContainText("Scratched");
  await expect(page.getByTestId("total-owed")).toHaveText("$105");
  const open = page.locator("#enter li").filter({ hasText: "Open 4D" });
  await open.getByText("Change rider or note").click();
  await open.getByLabel("Note").fill("Late start please");
  await open.getByRole("button", { name: "Save change" }).click();
  await expect(open.getByText("Change saved.")).toBeVisible();
});

test("volunteer: take a shift and drop it", async () => {
  await page.goto(`/events/${w.show}#volunteer`);
  await page.getByRole("button", { name: /Take shift.*Gate help/ }).click();
  await expect(page.locator("#volunteer li").filter({ hasText: "Gate help" })).toContainText("Your shift");
  await page.getByRole("button", { name: /Drop shift.*Gate help/ }).click();
  await expect(page.getByRole("button", { name: /Take shift.*Gate help/ })).toBeVisible();
});

test("follow the show live: up now, results, order of go, follow a rider", async () => {
  await page.goto(`/events/${w.show}`);
  const live = page.locator("#live");
  await expect(live.getByRole("list", { name: "Up now, on deck, in the hole" })).toContainText("Up now#2 Sam Fast");
  await expect(live.getByRole("table")).toContainText("Jo Barrel · FAST FRANK");
  await expect(live.getByRole("table")).toContainText("15.123");
  await live.getByLabel("Follow a rider or horse").fill("Lee");
  await live.getByRole("button", { name: "Follow", exact: true }).click();
  await expect(page).toHaveURL(/follow=Lee/);
  await expect(page.locator("#live li.bg-gold-soft").first()).toContainText("Lee QuickRED ROCKETFollowing");
  await page.getByRole("button", { name: "Follow this show", exact: true }).click();
  await expect(page.getByRole("button", { name: "Following this show", exact: true })).toBeVisible();
  const [watch] = await sql<{ n: string }>("select count(*) n from horsegpt.watches where owner_id = $1 and target_kind = 'event'", [w.memberId]);
  expect(watch.n).toBe("1");
});

test("plan a show day and download it for my calendar", async () => {
  await page.goto(`/events/${w.show}#plan`);
  await page.getByLabel("Run time").fill("10:00");
  await page.getByRole("button", { name: "Make my plan" }).click();
  await expect(page.getByText("Show-day plan saved.")).toBeVisible();
  const plan = page.locator("#plan").getByRole("heading", { name: /Plan for your run at .*10:00 AM/ });
  await expect(plan).toBeVisible();
  await expect(page.locator("#plan ol").first()).toContainText("7:40 AMLeave to haul");
  const href = await page.getByRole("link", { name: "Add to my calendar" }).getAttribute("href");
  const res = await page.request.get(href!);
  expect(res.headers()["content-type"]).toContain("text/calendar");
  expect(await res.text()).toContain("SUMMARY:Leave to haul:");
});

test("health papers check: good, expires before the show, missing", async () => {
  await page.goto(`/events/${w.show}#papers`);
  const h1 = page.getByRole("listitem", { name: `Papers for ${w.horse1}` });
  await expect(h1).toContainText("Coggins test: Good.");
  await expect(h1).toContainText("Health certificate (CVI): Expires before the show ends");
  const h2 = page.getByRole("listitem", { name: `Papers for ${w.horse2}` });
  await expect(h2).toContainText("Coggins test: Missing.");
  await expect(h2).toContainText("Health certificate (CVI): Missing.");
});

test("spectators: say I'm going with guests", async () => {
  await page.goto(`/events/${w.show}#spectators`);
  await expect(page.getByText("Tickets aren't sold in HorseGPT.")).toBeVisible();
  await page.getByLabel("Guests with you").fill("2");
  await page.locator("#spectators").getByRole("button", { name: "Save" }).click();
  await expect(page.getByText("Saved. The organizer can count you in.")).toBeVisible();
  const [r] = await sql<{ status: string; guests: number }>("select status, guests from horsegpt.event_rsvps where user_id = $1", [w.memberId]);
  expect(r).toEqual({ status: "going", guests: 2 });
});

test("check in: the gate pass shows the entry code, back number spot and QR", async () => {
  await page.goto(`/events/${w.show}/gate`);
  await expect(page.getByRole("heading", { name: "Gate pass" })).toBeVisible();
  const [en] = await sql<{ id: string }>("select id from horsegpt.entries where entrant_id = $1 and status = 'pending'", [w.memberId]);
  await expect(page.getByTestId("entry-code")).toHaveText(en.id.replace(/-/g, "").slice(0, 8).toUpperCase());
  await expect(page.getByRole("img", { name: /Check-in code for Open 4D/ })).toBeVisible();
  await checkA11y(page, "gate pass");
});

test("race entries: enter with a typed horse, then scratch", async () => {
  await page.goto(`/events/${w.race}`);
  await expect(page.getByRole("heading", { name: "Race entries" })).toBeVisible();
  await page.locator("#en-class").selectOption({ label: "350 yd Futurity Trial · $750" });
  await page.locator("#en-horse").selectOption({ label: "Another horse (type the name)" });
  await page.getByLabel("Another horse's name").fill("QUICK SILVER JET");
  await page.getByRole("button", { name: "Send entry" }).click();
  await expect(page.getByTestId("total-owed")).toHaveText("$750");
  await page.getByRole("button", { name: /Scratch.*350 yd Futurity Trial with QUICK SILVER JET/ }).click();
  await expect(page.getByTestId("total-owed")).toHaveText("$0");
});

test("entry form keeps my picks when something is missing", async () => {
  await page.goto(`/events/${w.race}`);
  await page.locator("#en-class").selectOption({ label: "350 yd Futurity Trial · $750" });
  await page.locator("#en-horse").selectOption({ label: "Another horse (type the name)" });
  await page.locator("#en-rider").fill("Kept Rider");
  await page.getByRole("button", { name: "Send entry" }).click();
  await expect(page.getByRole("alert").filter({ hasText: /Pick your horse/ })).toHaveText(/Pick your horse, or type the horse's name/);
  await expect(page.locator("#en-class option:checked")).toHaveText("350 yd Futurity Trial · $750");
  await expect(page.locator("#en-rider")).toHaveValue("Kept Rider");
});

test("a member with no horses types the horse's name (required)", async ({ browser }) => {
  const ctx = await browser.newContext({ ...test.info().project.use, baseURL: process.env.BASE_URL ?? "http://localhost:3000" });
  const p2 = await ctx.newPage();
  await signUpMember(p2, "nohorse");
  await p2.goto(`/events/${w.race}`);
  await expect(p2.locator("#en-horse")).toHaveCount(0);
  const name = p2.getByLabel("Horse's name");
  await expect(name).toHaveAttribute("required", "");
  await p2.locator("#en-class").selectOption({ label: "350 yd Futurity Trial · $750" });
  await name.fill("FIRST TIME FILLY");
  await p2.locator("#en-rider").fill("New Rider");
  await p2.getByRole("button", { name: "Send entry" }).click();
  await expect(p2.getByTestId("total-owed")).toHaveText("$750");
  await expect(p2.locator("#en-horse-name")).toHaveValue("");
  await checkA11y(p2, "entry form, no horses");
  await ctx.close();
});

test("flyer import: a photo becomes a draft event I can fix and save", async () => {
  await page.goto("/events/import");
  await checkA11y(page, "flyer import");
  const png = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=", "base64");
  await page.getByLabel("Flyer photo or PDF").setInputFiles({ name: "flyer.png", mimeType: "image/png", buffer: png });
  await page.getByRole("button", { name: "Read the flyer" }).click();
  await expect(page).toHaveURL(/\/events\/drafts\/[0-9a-f-]{36}\?new=1/);
  await expect(page.getByText("I read the flyer.")).toBeVisible();
  await expect(page.getByLabel("Event name")).toHaveValue("Cedar Draw Spring Barrel Bash");
  await expect(page.getByLabel("First day")).toHaveValue("2027-04-17");
  await expect(page.getByLabel("Class 1")).toHaveValue("Open 4D");
  await expect(page.getByLabel("Entry fee ($)").first()).toHaveValue("50");
  await checkA11y(page, "draft event");
  await page.getByLabel("Event name").fill(`${w.tag} Spring Barrel Bash`);
  await page.getByLabel("New class (optional)").first().fill("Pee Wee");
  await page.getByRole("button", { name: "Save draft" }).click();
  await expect(page.getByText("Draft saved. Only you can see it.")).toBeVisible();
  const [ev] = await sql<{ status: string; n: string }>(
    "select e.status, (select count(*) from horsegpt.classes c where c.event_id = e.id) n from horsegpt.events e where e.name = $1", [`${w.tag} Spring Barrel Bash`]);
  expect(ev).toEqual({ status: "draft", n: "4" });
  await page.goto("/events");
  await expect(page.getByRole("link", { name: new RegExp(`${w.tag} Spring Barrel Bash`) })).toBeVisible();
});
