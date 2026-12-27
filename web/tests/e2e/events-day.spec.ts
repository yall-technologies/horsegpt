import { randomUUID } from "node:crypto";
import { test, expect, type Browser, type Page, type TestInfo } from "@playwright/test";
import { loadSamples } from "../fixtures/screens/samples";
import { checkA11y, finishSetup, joinWithCode, setupInvite, sql, uniqueEmail } from "./helpers";

// Events and Entries, after an entry is in: changing the horse, handing an entry over, refunds and credit, money at the
// office, the paired timer with its splits, run videos, the season budget, follows, and what staff see. Three members
// work side by side: the rider, the show office and a friend who takes an entry. Nothing here is a real payment.
const IDS = ["aaaaaaaa", "bbbbbbbb", "cccccccc", "dddddddd", "eeeeeeee", "ffffffff", "99999999"];
const tag = `d${randomUUID().slice(0, 6)}`;
const fresh = new Map(IDS.map((i) => [i, randomUUID().slice(0, 8)]));
const uid = (head: string, n: number) => `${fresh.get(head)}-0000-4000-8000-00000000000${n}`;
const show = `${tag}-winter-classic`, EVENT = uid("bbbbbbbb", 1), OPEN = uid("cccccccc", 1), RELAY = uid("cccccccc", 3), STREAK = uid("dddddddd", 1);
const FIRST = uid("eeeeeeee", 1), GIVEN = uid("eeeeeeee", 4), BACK = uid("eeeeeeee", 5), KEPT = uid("eeeeeeee", 6), OWED = uid("eeeeeeee", 7), OTHERS = uid("eeeeeeee", 8);

test.describe.configure({ mode: "serial" });
let rider: Page, office: Page, taker: Page;
const who = { rider: "", office: "", taker: "" };

async function join(browser: Browser, info: TestInfo, first: string, last: string): Promise<{ page: Page; id: string }> {
  const ctx = await browser.newContext({ ...info.project.use, baseURL: process.env.BASE_URL ?? "http://localhost:3000" });
  const page = await ctx.newPage(), email = uniqueEmail("events-day");
  await joinWithCode(page, await setupInvite(email), email, first, last);
  await finishSetup(page);
  const [{ id }] = await sql<{ id: string }>("select id from auth.users where email = $1", [email]);
  return { page, id };
}
const one = async <T>(text: string, params: unknown[] = []) => (await sql<T>(text, params))[0]!;
const closeEntries = (closed: boolean) => sql(`update horsegpt.events set entries_close_at = now() + interval '${closed ? "-1 hour" : "3 days"}' where id = $1`, [EVENT]);
const entryCard = (page: Page, words: string) => page.locator("#enter li").filter({ hasText: words });
const officeTab = (tab: string) => office.goto(`/producer/events/${EVENT}?tab=${tab}`);
const ask = (words: string | RegExp) => office.locator("#requests li:not(details li)").filter({ hasText: words });
async function officeSays(words: string, yes: boolean, note = "") {
  const row = ask(words).first();
  await row.getByRole("radio", { name: yes ? "Yes" : "No", exact: true }).check();
  if (note) await row.getByLabel("Note to the rider (optional)").fill(note);
  await row.getByRole("button", { name: /^Send answer/ }).click();
  await expect(ask(words)).toHaveCount(0); // answered ones fold away below
}

test.beforeAll(async ({ browser }, info) => {
  test.setTimeout(180_000);
  const r = await join(browser, info, "Riley", "Rider"), o = await join(browser, info, "Olive", "Office"), t = await join(browser, info, "Taylor", "Taker");
  [rider, office, taker] = [r.page, o.page, t.page];
  Object.assign(who, { rider: r.id, office: o.id, taker: t.id });
  let text = loadSamples()["/events/[slug]"]!.make![0]!.replaceAll(":member", `'${r.id}'::uuid`);
  for (const [old, now] of fresh) text = text.replaceAll(old, now);
  text = text.replaceAll(uid("aaaaaaaa", 1), o.id); // the sample show's office is the member who signed up
  await sql(text.replaceAll("sample-", `${tag}-`).replaceAll("Sample ", `${tag} `).replaceAll("'sample ", `'${tag} `).replaceAll("sample.", `${tag}.`));
  await sql("insert into horsegpt.follows (follower, target_kind, target_id) values ($1, 'member', $2)", [r.id, t.id]);
  const mine = `'${r.id}', null, 'Riley Rider'`;
  // Straight in, past the entry rules a rider would meet on the page.
  await sql(`set session_replication_role = replica; insert into horsegpt.entries (id, event_id, class_id, entrant_id, animal_id, rider_name, horse_name, status, paid_how, fee_cents)
    select v.id::uuid, '${EVENT}', '${RELAY}', v.who::uuid, v.animal::uuid, v.rider, v.horse, v.status, v.how, 4000 from (values
      ('${GIVEN}', ${mine}, 'GIVE AWAY', 'paid', 'office'), ('${BACK}', ${mine}, 'MONEY BACK', 'paid', 'office'), ('${KEPT}', ${mine}, 'KEEP CREDIT', 'scratched', 'office'),
      ('${OWED}', ${mine}, 'STILL OWED', 'pending', null), ('${OTHERS}', '${t.id}', '${STREAK}', 'Taylor Taker', 'SAMPLE STREAK', 'paid', 'office')) v (id, who, animal, rider, horse, status, how)`);
});
test.afterAll(async () => { for (const p of [rider, office, taker]) await p?.context().close(); });

test("while entries are open the rider changes the horse alone; once closed the office decides", async () => {
  await rider.goto(`/events/${show}`);
  let card = entryCard(rider, "Open 4D · SAMPLE STREAK");
  await card.locator("summary", { hasText: "Change the horse" }).click();
  await card.getByLabel("Another horse's name").fill("BORROWED MARE");
  await card.getByRole("button", { name: /^Change the horse/ }).click();
  await expect(entryCard(rider, "Open 4D · BORROWED MARE")).toBeVisible();
  expect((await one<{ animal_id: string | null }>("select animal_id from horsegpt.entries where id = $1", [FIRST])).animal_id).toBeNull();

  await closeEntries(true);
  await rider.reload();
  card = entryCard(rider, "Open 4D · BORROWED MARE");
  await card.locator("summary", { hasText: "Change the horse" }).click();
  await card.getByLabel("Horse", { exact: true }).selectOption(STREAK);
  await card.getByRole("button", { name: /^Change the horse/ }).click();
  await expect(rider.locator("#enter").getByText("Change the horse to SAMPLE STREAK").first()).toBeVisible();
  await expect(rider.locator("#enter").getByText("Waiting for the office", { exact: true })).toBeVisible();
  await checkA11y(rider, "event page with a request");

  await officeTab("entries");
  await expect(ask("Riley R. asks to change a horse")).toContainText("New horse: SAMPLE STREAK");
  await checkA11y(office, "show office requests");
  await officeSays("Riley R. asks to change a horse", true, "Bring the new papers.");
  await rider.reload();
  await expect(rider.locator("#enter").getByText("The office said: Bring the new papers.")).toBeVisible();
  expect((await one<{ animal_id: string }>("select animal_id from horsegpt.entries where id = $1", [FIRST])).animal_id).toBe(STREAK);
});

test("an entry is handed to a friend: the friend says yes, then the office, and it is theirs", async () => {
  await rider.goto(`/events/${show}`);
  const card = entryCard(rider, "Partner Relay · GIVE AWAY");
  await card.locator("summary", { hasText: "Hand this entry to someone" }).click();
  await card.getByLabel("Who gets it").selectOption(who.taker);
  await card.getByLabel("Note (optional)").last().fill("My mare is sore.");
  await card.getByRole("button", { name: /^Ask them/ }).click();
  await expect(rider.locator("#enter").getByText("Waiting for Taylor T.")).toBeVisible();

  await officeTab("entries");
  await expect(ask("hands an entry to")).toHaveCount(0); // not the office's business until the friend says yes
  await taker.goto(`/events/${show}`);
  const offer = taker.locator("#enter li").filter({ hasText: "Riley R. wants to hand you Partner Relay" });
  await expect(offer).toContainText("My mare is sore.");
  await offer.getByLabel("Horse's name").fill("TAYLOR GELDING");
  await offer.getByRole("button", { name: /^Take the entry/ }).click();
  await expect(offer.getByRole("alert")).toBeVisible(); // the show's rules come first
  await offer.getByLabel("I read the entry rules and agree").check();
  await offer.getByRole("button", { name: /^Take the entry/ }).click();
  await expect(offer).toHaveCount(0);

  await officeTab("entries");
  await officeSays("Riley R. hands an entry to Taylor T.", true);
  const got = await one<{ entrant_id: string; horse_name: string; status: string }>("select entrant_id, horse_name, status from horsegpt.entries where id = $1", [GIVEN]);
  expect(got).toEqual({ entrant_id: who.taker, horse_name: "TAYLOR GELDING", status: "paid" });
  await taker.reload();
  await expect(entryCard(taker, "Partner Relay · TAYLOR GELDING").first()).toBeVisible();
  await rider.reload();
  await expect(entryCard(rider, "Partner Relay · GIVE AWAY")).toHaveCount(0);
});

test("a scratched entry's money comes back as a refund in the money book, or as credit", async () => {
  await rider.goto(`/events/${show}`);
  await entryCard(rider, "Partner Relay · MONEY BACK").getByRole("button", { name: /^Scratch/ }).click();
  for (const [horse, words] of [["MONEY BACK", "Ask for a refund"], ["KEEP CREDIT", "Ask for credit"]] as const) {
    const card = entryCard(rider, `Partner Relay · ${horse}`);
    await expect(card).toContainText("You paid $40 for this entry.");
    await card.locator("summary", { hasText: words }).click();
    await card.getByRole("button", { name: new RegExp(`^${words}`) }).click();
    await expect(card).not.toContainText("You paid $40 for this entry.");
  }
  await officeTab("entries");
  await expect(ask("Riley R. asks for a refund")).toContainText("hand back $40");
  await officeSays("Riley R. asks for a refund", true);
  await officeSays("Riley R. asks for credit", true);
  expect(Number((await one<{ c: string }>("select amount_cents as c from horsegpt.office_ledger where event_id = $1 and kind = 'refund'", [EVENT])).c)).toBe(-4000);
  expect(Number((await one<{ c: string }>("select sum(amount_cents) as c from horsegpt.event_credits where user_id = $1", [who.rider])).c)).toBe(4000);
});

test("the office takes part of what is owed, never more, and the rider's credit covers the rest", async () => {
  await officeTab("money");
  const row = office.locator("#owed li").filter({ hasText: "Riley R." });
  await expect(row).toContainText("Left: $40");
  await row.getByLabel("Amount ($)").fill("60");
  await row.getByRole("button", { name: /^Take payment/ }).click();
  await expect(row.getByRole("alert")).toBeVisible();
  await row.getByLabel("Amount ($)").fill("10");
  await row.getByRole("button", { name: /^Take payment/ }).click();
  await expect(row).toContainText("Left: $30");
  await checkA11y(office, "who owes the office");
  expect(Number((await one<{ c: string }>("select amount_cents as c from horsegpt.office_ledger where event_id = $1 and kind = 'cash_in'", [EVENT])).c)).toBe(1000);

  await rider.goto(`/events/${show}`);
  await expect(rider.locator("#owe")).toContainText("You have $40 credit with this office.");
  await rider.locator("#owe").getByRole("button", { name: "Use it here" }).click();
  await expect(rider.locator("#owe").getByRole("button", { name: "Use it here" })).toHaveCount(0);
  await expect.poll(async () => (await one<{ status: string }>("select status from horsegpt.entries where id = $1", [OWED])).status).toBe("paid");
  expect(Number((await one<{ c: string }>("select sum(amount_cents) as c from horsegpt.event_credits where user_id = $1", [who.rider])).c)).toBe(1000);
});

test("the office says who can enter, and the rider's cart asks for it; the finder finds the show by its ground", async () => {
  await closeEntries(false);
  await officeTab("classes");
  const cls = office.getByRole("article").filter({ has: office.getByRole("heading", { name: "Open 4D", exact: true }) });
  await cls.locator("summary", { hasText: "Change this class" }).click();
  await cls.getByLabel("Registry", { exact: true }).selectOption("AQHA");
  await cls.getByLabel("Oldest horse (optional)").fill("9");
  await cls.getByLabel("Registered horses only").check();
  await cls.getByRole("button", { name: "Save class" }).click();
  await expect.poll(async () => (await one<{ r: boolean }>("select registered_only as r from horsegpt.classes where id = $1", [OPEN])).r).toBe(true);
  await officeTab("details");
  await office.getByLabel("Indoor or outdoor").selectOption("Covered");
  await office.getByLabel("Ground", { exact: true }).selectOption("Sand");
  await office.getByRole("button", { name: "Save details" }).click();
  await expect.poll(async () => (await one<{ g: string | null }>("select ground as g from horsegpt.events where id = $1", [EVENT])).g).toBe("Sand");

  await rider.goto(`/events/${show}`);
  await expect(rider.locator("#bill")).toContainText("Registered horses only (AQHA)");
  await rider.locator("#en-class").selectOption({ label: "Open 4D · $50" });
  await expect(rider.getByLabel("Registration number", { exact: true })).toBeVisible();
  await expect(rider.getByRole("list", { name: "Good to know" })).toContainText("Horses 9 years old and under");
  await rider.goto(`/events?q=${tag}`);
  await rider.getByText("More filters").click();
  await rider.getByLabel("Indoor or outdoor").selectOption("Covered");
  await rider.getByLabel("Ground", { exact: true }).selectOption("Sand");
  await rider.getByRole("button", { name: "Find events" }).click();
  await expect(rider).toHaveURL(/ground=Sand/);
  await expect(rider.getByRole("heading", { name: "1 event found" })).toBeVisible();
  await checkA11y(rider, "finder with the new filters");
});

test("a paired timer saves runs by itself and the live board shows the splits", async ({ playwright, baseURL }) => {
  await sql("update horsegpt.classes set status = 'drawn', show_on_horsegpt = true where id = $1", [OPEN]);
  await officeTab("scoring");
  await office.getByLabel("Timer name").fill("Main gate timer");
  await office.locator("#timer-class").selectOption({ label: "Open 4D" });
  await office.getByRole("button", { name: "Pair timer" }).click();
  const shown = office.locator("code").filter({ hasText: /^hgt_[0-9a-f]+$/ });
  await expect(shown).toBeVisible();
  const key = (await shown.textContent())!;
  // The timer is its own machine: no cookies, only its key.
  const timer = await playwright.request.newContext({ baseURL });
  const send = async (reads: object[], k = key) => timer.post("/api/timers", { headers: { authorization: `Bearer ${k}` }, data: { reads } });
  expect((await send([{ id: "x", kind: "start" }], "hgt_00")).status()).toBe(401);
  expect((await send([{ id: "x", kind: "lap" }])).status()).toBe(400);
  const run = [{ id: "1-start", kind: "start" }, { id: "1-split", kind: "split", split: 1, seconds: 5.123 }, { id: "1-finish", kind: "finish", seconds: 15.234 }];
  expect(await (await send(run)).json()).toEqual({ taken: 3, saved: 1, problem: null });
  expect(await (await send(run)).json()).toEqual({ taken: 0, saved: 0, problem: null });
  expect((await send([{ id: "2-start", kind: "start" }])).status()).toBe(200);
  await timer.dispose();
  const saved = await one<{ t: string; by: string }>("select time_seconds::text as t, recorded_by as by from horsegpt.results where class_id = $1", [OPEN]);
  expect(saved).toEqual({ t: "15.234", by: who.office });

  await office.reload();
  await expect(office.getByRole("region", { name: "Timers" })).toContainText("Finish 15.234 seconds");
  await expect(shown).toHaveCount(0); // the key shows once
  await checkA11y(office, "timers and run videos");
  await rider.goto(`/events/${show}`);
  await expect(rider.locator("#live")).toContainText("Split 1 5.123");
  await expect(rider.locator("#live")).toContainText("15.234");
  await expect(rider.locator("#live")).toContainText("On course since");
  await checkA11y(rider, "live board with splits");
  await office.getByRole("button", { name: /^Stop using this timer/ }).click();
  await expect(office.getByText("No timer paired yet.")).toBeVisible();
});

test("staff add a video partner and its month, and sort what the AI found", async () => {
  await sql(`insert into horsegpt.event_finds (name, name_key, kind, starts_on, city, state, url, quote, confidence, found_by) values
    ($1, lower($1), 'jackpot', current_date + 30, 'Ada', 'OK', 'https://example.com/bash', 'Entries open Monday', 90, 'chat'), ($2, lower($2), 'other', current_date + 31, null, 'OK', 'https://example.com/sale', 'A sale of tack', 60, 'job')`, [`${tag} Barrel Bash`, `${tag} Tack Sale`]);
  await sql("insert into horsegpt.admins (user_id) values ($1)", [who.office]);
  await office.goto("/admin/events");
  const add = office.locator("#video-partners");
  await add.locator("#vn-new").fill(`${tag} Creek Video`);
  await add.locator("#vs-new").fill("https://example.com");
  await add.locator("#vp-new").fill("20");
  await add.getByLabel("On, so show offices can pick them").last().check();
  await add.getByRole("button", { name: "Add partner" }).click();
  await expect(add.locator("li").filter({ hasText: `${tag} Creek Video` })).toContainText("Our share 20%");
  await add.getByLabel("Partner", { exact: true }).selectOption({ label: `${tag} Creek Video` });
  await add.getByLabel("Month", { exact: true }).fill("2026-11");
  await add.getByLabel("Sales in dollars").fill("250");
  await add.getByRole("button", { name: "Save month" }).click();
  await expect(add.locator("li").filter({ hasText: `November 2026 · ${tag} Creek Video` })).toContainText("our share $50");
  const find = (name: string) => office.locator("#finds li").filter({ hasText: `${tag} ${name}` });
  await expect(find("Barrel Bash")).toContainText("Found while answering a member");
  await checkA11y(office, "staff finds and video partners");
  await find("Barrel Bash").getByRole("button", { name: /^Add it/ }).click();
  await expect(find("Barrel Bash")).toHaveCount(0);
  await find("Tack Sale").getByRole("button", { name: /^Not an event/ }).click();
  await expect(find("Tack Sale")).toHaveCount(0);
  expect((await one<{ n: string }>("select count(*) as n from horsegpt.events where name = $1", [`${tag} Barrel Bash`])).n).toBe("1");
  await sql("delete from horsegpt.admins where user_id = $1", [who.office]);
});

test("the office adds run videos by back number, and only the rider's own show up to watch", async () => {
  await officeTab("scoring");
  await office.getByLabel("Who filmed them").selectOption({ label: `${tag} Creek Video` });
  await office.locator("#clip-lines").fill("103, https://example.com/run-103, 25\n999, https://example.com/run-999\nnot a line");
  await office.getByRole("button", { name: "Add videos" }).click();
  const said = office.getByRole("alert").filter({ hasText: "Videos added: 1." });
  await expect(said).toContainText("didn't match: 999");
  await expect(said).toContainText("not a line");
  await expect(office.locator("#clip-lines")).toHaveValue(/run-999/); // left in the box to fix
  await taker.goto(`/events/${show}`);
  await expect(taker.getByRole("heading", { name: "Your run videos" })).toHaveCount(0);
  await rider.goto("/events/mine");
  const mine = rider.getByRole("region", { name: "Your run videos" });
  await expect(mine).toContainText(`Filmed by ${tag} Creek Video · $25 on their site`);
  await rider.route("https://example.com/**", (r) => r.fulfill({ contentType: "text/html", body: "<title>Run 103</title>" }));
  await mine.getByRole("button", { name: /^Watch or buy/ }).click();
  await expect(rider).toHaveURL("https://example.com/run-103");
  expect((await one<{ n: number }>("select opened as n from horsegpt.run_clips where event_id = $1", [EVENT])).n).toBe(1);
});

test("my entries: the season budget, and my horse entered by someone else", async () => {
  await rider.goto("/events/mine");
  await expect(rider.locator("#owned")).toContainText("SAMPLE STREAK");
  const budget = rider.locator("#budget");
  await budget.getByLabel("Budget for the year").fill("1500");
  await budget.getByRole("button", { name: "Set budget" }).click();
  await expect(budget).toContainText(/You have \$[\d,.]+ left/);
  await budget.getByLabel("Budget for the year").fill("1");
  await budget.getByRole("button", { name: "Change budget" }).click();
  await expect(budget).toContainText(/left|over/);
  await expect(budget).toContainText("of $1");
  await checkA11y(rider, "my entries with a budget");
  await budget.getByRole("button", { name: "Clear budget" }).click();
  await expect(budget.getByRole("button", { name: "Set budget" })).toBeVisible();
});

test("follow the arena and the yearly show, and stop from saved searches", async () => {
  await rider.goto(`/events/${show}`);
  await rider.getByRole("button", { name: "Follow this arena" }).click();
  await expect(rider.getByRole("button", { name: "Following this arena" })).toBeVisible();
  await rider.getByRole("button", { name: "Follow this show every year" }).click();
  await expect(rider.getByRole("button", { name: "Following this show every year" })).toBeVisible();
  await rider.goto("/events/alerts");
  const list = rider.locator("#follows li");
  await expect(list).toHaveCount(2);
  await list.filter({ hasText: "Arena" }).first().getByRole("button", { name: /^Remove/ }).click();
  await expect(list).toHaveCount(1);
  await checkA11y(rider, "arenas and shows followed");
});

test("a show entered elsewhere: every detail its form asks for is ready to copy", async () => {
  await rider.goto(`/events/${tag}-listed-rodeo`);
  const part = rider.locator("#competing");
  await part.getByText("Get your entry ready").click();
  await part.locator("#ho-class").fill("Open");
  await part.locator("#ho-rider").fill("Riley Rider");
  await expect(part.getByRole("listitem").filter({ hasText: "Show:" })).toContainText(`${tag} Listed Rodeo`);
  await expect(part.getByRole("listitem").filter({ hasText: "Horse:" })).toContainText("SAMPLE STREAK");
  await expect(part.getByRole("link", { name: "Open the show's entry page" })).toHaveAttribute("href", "https://example.org/listing/1");
  await part.getByRole("button", { name: "Copy all" }).click();
  await expect(part.getByRole("status")).toHaveText(/All copied|Copying didn't work here/);
});
