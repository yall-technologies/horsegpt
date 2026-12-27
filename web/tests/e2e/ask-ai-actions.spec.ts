import { test, expect, type Page, type Browser } from "@playwright/test";
import pg from "pg";
import { randomUUID } from "node:crypto";
import { readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import { signUpMember, sql } from "./helpers";
// Days in the test barn's time zone (Chicago), not UTC: evening runs were a day ahead.
const chicagoYmd = (d: Date) => new Intl.DateTimeFormat("en-CA", { timeZone: "America/Chicago", year: "numeric", month: "2-digit", day: "2-digit" }).format(d);

// Every "do it for me" action, asked through the Ask AI panel on its page, on phone and laptop (one run per project).
// The stand-in model (scripts/mock-services.mjs) asks for the tool named by "MOCKTOOL name {json}" in the message,
// like a real model would; the action itself runs for real as the signed-in member against the test database
// (row security applies). Each step checks the database: private actions save at once and Undo takes them back;
// public or money actions (post_listing, set_ad_status, enter_show) make a Confirm card and save nothing until Confirm.
// Add a new action to lib/agent/actions.ts -> add a step here (the last test fails if one is missing).

const DB = process.env.TEST_DATABASE_URL ?? "postgresql://postgres:postgres@127.0.0.1:54322/postgres";
const day = (n: number) => chicagoYmd(new Date(Date.now() + n * 86_400_000));

type World = { tag: string; memberId: string; horse: string; eventSlug: string; classId: string };
let page: Page;
let w: World;
const covered = new Set<string>();

async function makeWorld(p: Page): Promise<World> {
  const tag = `a${randomUUID().slice(0, 6)}`;
  const email = await signUpMember(p, "askai");
  const [{ id: memberId }] = await sql<{ id: string }>("select id from auth.users where email = $1", [email]);
  // Many questions in one run: Pro (300 AI uses a day) instead of Free's 3.
  await sql("insert into horsegpt.plan_grants (user_id, plan_slug, reason) values ($1, 'pro', 'e2e: Ask AI actions') on conflict (user_id) do update set plan_slug = 'pro'", [memberId]);
  // The horse story and sharing tools start off in Admin > AI tools; this run tries them switched on.
  await sql("update horsegpt.ai_tool_registry set enabled = true where tool_key = 'horse_story_and_sharing'");
  // An upcoming show with one open class, owned by someone else (triggers off for these seeded rows only).
  const owner = randomUUID();
  const eventSlug = `${tag}-ai-test-show`;
  let classId = "";
  const c = new pg.Client({ connectionString: DB });
  await c.connect();
  try {
    await c.query("set session_replication_role = replica");
    await c.query(`insert into auth.users (id, instance_id, aud, role, email, created_at, updated_at) values ($1, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', $2, now(), now())`,
      [owner, `owner-${tag}@example.test`]);
    const ev = await c.query(`insert into horsegpt.events (owner_id, name, slug, kind, starts_on, ends_on, venue, city, state, timezone, entries_close_at, status)
      values ($1, $2, $3, 'show', $4, $5, 'Test Arena', 'Stephenville', 'TX', 'America/Chicago', now() + interval '5 days', 'published') returning id`,
      [owner, `${tag} AI Test Show`, eventSlug, day(20), day(21)]);
    const cls = await c.query(`insert into horsegpt.classes (event_id, name, kind, entry_fee_cents, office_fee_cents, division_count, sort, status, show_on_horsegpt)
      values ($1, 'Open 4D', '4d', 5000, 500, 4, 10, 'open', false) returning id`, [ev.rows[0].id]);
    classId = cls.rows[0].id;
  } finally { await c.end(); }
  return { tag, memberId, horse: `AI TEST ${tag.toUpperCase()}`, eventSlug, classId };
}

// A horse's own AI tools start switched off in Admin > AI tools, so this run turns them on and puts them back.
const horseTools = (on: boolean) => sql("update horsegpt.ai_tool_registry set enabled = $1 where tool_key = 'horse_story_and_sharing'", [on]);
test.describe.configure({ mode: "serial" });
test.beforeAll(async ({ browser }: { browser: Browser }, info) => {
  test.setTimeout(90_000);
  const ctx = await browser.newContext({ ...info.project.use, baseURL: process.env.BASE_URL ?? "http://localhost:3000" });
  page = await ctx.newPage();
  w = await makeWorld(page);
  await horseTools(true);
});
test.afterAll(async () => { await horseTools(false); await page?.context().close(); });

type Logged = { id: string; status: string; summary: string; result: { table?: string; id?: string; ids?: string[] } | null; error: string | null };
async function lastLog(action: string, since?: string): Promise<Logged | undefined> {
  const [row] = await sql<Logged>(
    "select id, status, summary, result, error from horsegpt.agent_actions where user_id = $1 and action = $2 and created_at >= coalesce($3::timestamptz, '-infinity') order by created_at desc limit 1",
    [w.memberId, action, since ?? null]);
  return row;
}
async function rowCount(table: string, id: string): Promise<number> {
  if (!/^[a-z_]+$/.test(table)) throw new Error(`odd table ${table}`);
  const [r] = await sql<{ n: number }>(`select count(*)::int as n from horsegpt.${table} where id = $1`, [id]);
  return r.n;
}

/** Ask the page's AI helper to run one action; returns the card it made and the logged row. */
async function askOn(path: string, words: string, action: string, args: Record<string, unknown>, expectStatus: "done" | "pending") {
  covered.add(action);
  // This file asks ~25 questions back to back; the real 10-a-minute safety limit (chat_quota) would stop it.
  // Age this test database's recent question stamps so the limit stays on but this run isn't throttled.
  await sql("update horsegpt_lockbox.question_log set asked_at = asked_at - interval '2 minutes' where asked_at > now() - interval '2 minutes'");
  await page.goto(path, { waitUntil: "networkidle" });
  await page.getByTestId("page-helper-open").first().click();
  const panel = page.getByTestId("page-helper");
  await panel.getByPlaceholder("Ask, or tell me what to do").fill(`${words} MOCKTOOL ${action} ${JSON.stringify(args)}`);
  const [{ t0 }] = await sql<{ t0: string }>("select now()::text as t0");
  await panel.getByRole("button", { name: "Send" }).click();
  // Wait for this question's own log row (not an older card still on the page), then use the card that shows it.
  await expect.poll(async () => { const l = await lastLog(action, t0); return l ? `${l.status} ${l.error ?? ""}`.trim() : "no log row yet"; },
    { message: `${action}: logged`, timeout: 30_000 }).toBe(expectStatus);
  const log = (await lastLog(action, t0))!;
  expect(log.summary, `${action}: the log row has a summary to find its card by`).toBeTruthy();
  // Pin the card by its place on the page: its words change after Confirm or Undo, its place doesn't.
  const cards = panel.getByTestId("agent-card");
  await expect(cards.filter({ hasText: log.summary })).not.toHaveCount(0, { timeout: 30_000 });
  const texts = await cards.allInnerTexts();
  let at = -1; texts.forEach((t, i) => { if (t.includes(log.summary)) at = i; });
  const card = cards.nth(at);
  await expect(card).toHaveAttribute("data-status", expectStatus, { timeout: 30_000 });
  return { card, log };
}

/** A private action: saved now (row exists), Undo takes it away (row gone) unless keep says the row stays. */
async function savedThenUndone(path: string, words: string, action: string, args: Record<string, unknown>, keep = false) {
  const { card, log } = await askOn(path, words, action, args, "done");
  const table = log.result?.table;
  const id = log.result?.id;
  if (table && id && !keep) expect(await rowCount(table, id)).toBe(1);
  await card.getByRole("button", { name: "Undo" }).click();
  await expect(card).toHaveAttribute("data-status", "undone", { timeout: 15_000 });
  expect((await lastLog(action))?.status).toBe("undone");
  if (table && id && !keep) expect(await rowCount(table, id)).toBe(0);
  return log;
}

test("horse and barn care actions save for real and Undo takes them back", async () => {
  test.setTimeout(240_000);
  // add_horse stays (the rest act on it); its Undo is checked at the end.
  const { log: horse } = await askOn("/horses", `Add my horse ${w.horse}`, "add_horse", { name: w.horse, breed: "Quarter Horse", sex: "gelding" }, "done");
  expect(await rowCount("animals", horse.result!.id!)).toBe(1);

  const upd = await savedThenUndone("/horses", "Fix his color", "update_horse", { horse: w.horse, color: "Sorrel" }, true);
  const [after] = await sql<{ color: string | null }>("select color from horsegpt.animals where id = $1", [horse.result!.id]);
  expect(after.color, `update_horse ${upd.id}: Undo puts the old color back`).toBeNull();

  await savedThenUndone("/barn", "Farrier did his feet today", "log_care", { horse: w.horse, kind: "trim", findings: "TEST trim" });
  await savedThenUndone("/health", "Temp 100.4 this morning", "log_vitals", { horse: w.horse, temp_f: 100.4, pulse: 36 });
  await savedThenUndone("/reminders", "Remind me to order feed", "add_reminder", { title: `TEST order feed ${w.tag}`, date: day(2) });
  await savedThenUndone("/money", "Spent 45 on fly spray", "add_expense", { amount: 45, kind: "supplements", vendor: "TEST store" });
});

test("a horse's own actions: story, About text, follow, a card to share, missing alert", async () => {
  test.setTimeout(300_000);
  await savedThenUndone("/horses", "She won her first futurity today", "add_milestone", { horse: w.horse, title: "TEST first futurity win", date: "today" });

  const [{ id }] = await sql<{ id: string }>("select id from horsegpt.animals where owner_id = $1 and name = $2", [w.memberId, w.horse]);
  const about = () => sql<{ about: string | null }>("select about from horsegpt.horse_life where animal_id = $1", [id]).then((r) => r[0]?.about ?? null);
  const { card: story } = await askOn("/horses", "Write his story", "write_horse_story", { horse: w.horse, about: "TEST a sorrel gelding who loves the trailer." }, "done");
  expect(await about()).toBe("TEST a sorrel gelding who loves the trailer.");
  await story.getByRole("button", { name: "Undo" }).click();
  await expect(story).toHaveAttribute("data-status", "undone", { timeout: 15_000 });
  expect(await about(), "Undo puts back what was there").toBeNull();

  // Another member's horse, found by its whole name.
  const [{ owner_id: other }] = await sql<{ owner_id: string }>("select owner_id from horsegpt.events where slug = $1", [w.eventSlug]);
  const [{ id: theirs }] = await sql<{ id: string }>("insert into horsegpt.animals (owner_id, name, visibility) values ($1, $2, 'members') returning id", [other, `Sample Followed ${w.tag}`]);
  const follows = () => sql("select 1 from horsegpt.follows where follower = $1 and target_kind = 'animal' and target_id = $2", [w.memberId, theirs]).then((r) => r.length);
  const { card: follow } = await askOn("/horses", "Follow that horse", "follow_horse", { horse: `Sample Followed ${w.tag}` }, "done");
  expect(await follows()).toBe(1);
  await follow.getByRole("button", { name: "Undo" }).click();
  await expect(follow).toHaveAttribute("data-status", "undone", { timeout: 15_000 });
  expect(await follows()).toBe(0);

  const cards = () => sql<{ stopped_at: string | null }>("select stopped_at from horsegpt.horse_cards where animal_id = $1", [id]);
  const { card: share } = await askOn("/horses", "Make a card for the buyer", "share_horse_card", { horse: w.horse, for: "Sample Buyer", days: 3, parts: ["results"] }, "pending");
  expect(await cards(), "no card before Confirm").toHaveLength(0);
  await share.getByRole("button", { name: "Confirm" }).click();
  await expect(share).toHaveAttribute("data-status", "done", { timeout: 15_000 });
  expect((await cards())[0].stopped_at).toBeNull();
  await share.getByRole("button", { name: "Undo" }).click();
  await expect(share).toHaveAttribute("data-status", "undone", { timeout: 15_000 });
  expect((await cards())[0].stopped_at, "Undo closes the link").not.toBeNull();

  const alerts = () => sql<{ found_at: string | null }>("select found_at from horsegpt.horse_alerts where animal_id = $1", [id]);
  const { card: missing } = await askOn("/horses", "He got out last night", "report_horse_missing", { horse: w.horse, last_seen_at: "Sample Road, Stephenville", date: "yesterday" }, "pending");
  expect(await alerts(), "nothing posted before Confirm").toHaveLength(0);
  await missing.getByRole("button", { name: "Confirm" }).click();
  await expect(missing).toHaveAttribute("data-status", "done", { timeout: 15_000 });
  expect((await alerts())[0].found_at).toBeNull();
  await missing.getByRole("button", { name: "Undo" }).click();
  await expect(missing).toHaveAttribute("data-status", "undone", { timeout: 15_000 });
  expect((await alerts())[0].found_at, "Undo closes the alert").not.toBeNull();
});

test("the AI reads a horse's story and pedigree, and puts up the button to hand it over", async () => {
  test.setTimeout(120_000);
  await page.goto("/horses", { waitUntil: "networkidle" });
  await page.getByTestId("page-helper-open").first().click();
  const panel = page.getByTestId("page-helper");
  for (const [tool, args, button] of [["horse_timeline", {}, "Open"], ["explain_pedigree", {}, "Pedigree of"], ["horse_screen", { screen: "sell" }, "Hand over or sell"]] as const) {
    await sql("update horsegpt_lockbox.question_log set asked_at = asked_at - interval '2 minutes' where asked_at > now() - interval '2 minutes'");
    await panel.getByPlaceholder("Ask, or tell me what to do").fill(`About my horse MOCKTOOL ${tool} ${JSON.stringify({ horse: w.horse, ...args })}`);
    await panel.getByRole("button", { name: "Send" }).click();
    await expect(panel.getByRole("link", { name: `${button} ${w.horse}` }), tool).toBeVisible({ timeout: 30_000 });
    await expect(panel.getByText(`Mock reply after ${tool}`), `${tool}: the whole answer is in`).toBeVisible({ timeout: 30_000 });
  }
  await panel.getByRole("link", { name: /^Hand over or sell/ }).click();
  await expect(page).toHaveURL(/\/people\/sell/, { timeout: 30_000 });
});

test("feed running low: over the most it may cost it stops, under it the order waits for Confirm", async () => {
  test.setTimeout(120_000);
  const storeTool = (on: boolean) => sql("update horsegpt.ai_tool_registry set enabled = $1 where tool_key = 'reorder_feed_from_store'", [on]);
  const id = async (q: string, args: unknown[]) => (await sql<{ id: string }>(q, args))[0].id;
  // The store's owner is a real second member: a store whose owner has no account isn't shown to anyone.
  const seller = await page.context().browser()!.newContext({ baseURL: process.env.BASE_URL ?? "http://localhost:3000" });
  const owner = await id("select id from auth.users where email = $1", [await signUpMember(await seller.newPage(), "feedowner")]);
  await seller.close();
  const shop = await id("insert into horsegpt.shops (owner_id, name) values ($1, $2) returning id", [owner, `Sample Feed ${w.tag}`]);
  await sql("insert into horsegpt.store_setup (shop_id, tax_percent) values ($1, 0)", [shop]);
  const product = await id("insert into horsegpt.shop_products (shop_id, title, status) values ($1, 'Sample sweet feed', 'live') returning id", [shop]);
  const size = await id("insert into horsegpt.shop_variants (product_id, price_cents, stock) values ($1, 2000, 50) returning id", [product]);
  await sql("insert into horsegpt.store_members (user_id, shop_id) values ($1, $2)", [w.memberId, shop]);
  const item = await id("insert into horsegpt.inventory_items (created_by, name, kind, on_hand, use_per_day, reorder_days) values ($1, 'Barn sweet feed', 'grain', 1, 1, 7) returning id", [w.memberId]);
  await sql("insert into horsegpt.store_barn_links (item_id, user_id, variant_id, qty) values ($1, $2, $3, 3)", [item, w.memberId, size]);
  const orders = () => sql<{ total_cents: number; buyer_id: string }>("select total_cents, buyer_id from horsegpt.shop_orders where shop_id = $1", [shop]);
  await storeTool(true);
  try {
    // Asked with a most of $70, then the price goes up while the card waits: nothing is sent.
    const { card: dear } = await askOn("/barn/stock", "Order more feed", "reorder_feed", { most_dollars: 70 }, "pending");
    await sql("update horsegpt.shop_variants set price_cents = 9000 where id = $1", [size]);
    await dear.getByRole("button", { name: "Confirm" }).click();
    await expect.poll(async () => (await lastLog("reorder_feed"))?.status, { timeout: 15_000 }).toBe("failed");
    expect(await orders()).toHaveLength(0);
    await sql("update horsegpt.shop_variants set price_cents = 2000 where id = $1", [size]);
    const { card, log } = await askOn("/barn/stock", "Order more feed", "reorder_feed", { most_dollars: 70 }, "pending");
    expect(log.summary).toContain("for $60: 3 × Sample sweet feed");
    expect(await orders(), "nothing sent before Confirm").toHaveLength(0);
    await card.getByRole("button", { name: "Confirm" }).click();
    await expect(card).toHaveAttribute("data-status", "done", { timeout: 15_000 });
    expect(await orders()).toEqual([{ total_cents: 6000, buyer_id: w.memberId }]);
  } finally { await storeTool(false); }
});

test("calendar actions: add, move, mark done, each with Undo", async () => {
  test.setTimeout(240_000);
  const title = `TEST farrier ${w.tag}`;
  const { log } = await askOn("/calendar", "Put the farrier on the calendar", "add_calendar_item", { title, date: day(3), horses: [w.horse] }, "done");
  // add_calendar_item saves one item per horse, so its result is a list of ids (one horse here)
  expect(log.result?.ids).toHaveLength(1);

  await savedThenUndone("/calendar", "Move the farrier", "move_calendar_item", { item: title, to_date: day(5) }, true);
  await savedThenUndone("/calendar", "Farrier is done", "mark_item_done", { item: title }, true);

  // Then the calendar item's own Undo, from its card in the AI activity page: the item is gone.
  await page.goto(`/ai/do/${log.id}`, { waitUntil: "networkidle" });
  const own = page.getByTestId("agent-card").first();
  await own.getByRole("button", { name: "Undo" }).click();
  await expect(own).toHaveAttribute("data-status", "undone", { timeout: 15_000 });
  expect(await rowCount(log.result!.table!, log.result!.id!)).toBe(0);
});

test("riding, goals, training plans and stock actions save for real with Undo", async () => {
  test.setTimeout(300_000);
  await savedThenUndone("/ride", "Log a 30 minute ride today", "log_ride", { kind: "ride", horse: w.horse, minutes: 30, what: "TEST pattern work" });
  const goalTitle = `TEST ride 4 times ${w.tag}`;
  const { log: goal } = await askOn("/goals", "Set a goal", "add_goal", { kind: "rides_per_week", title: goalTitle, target: 4 }, "done");
  await savedThenUndone("/goals", "I made it", "mark_goal_met", { goal: goalTitle }, true);
  const [g] = await sql<{ done_at: string | null }>(`select done_at from horsegpt.${goal.result!.table} where id = $1`, [goal.result!.id]);
  expect(g.done_at, "mark_goal_met Undo reopens the goal").toBeNull();

  await savedThenUndone("/ride", "Make me a two week plan", "add_training_plan", {
    title: `TEST first barrel plan ${w.tag}`, goal: "Tighter first barrel", horse: w.horse, weeks: 2,
    items: [{ day: 1, exercise: "Circles at the first barrel", minutes: 20 }, { day: 3, exercise: "Slow pattern", minutes: 15 }],
  });

  const tagNo = `T${w.tag.slice(1, 5)}`;
  const { log: stock } = await askOn("/stock", `Add steer ${tagNo}`, "add_stock", { tag: tagNo, kind: "cattle", use_for: "team_roping", sex: "steer" }, "done");
  expect(await rowCount("stock_animals", stock.result!.id!)).toBe(1);
  await savedThenUndone("/stock", `Log 6 runs on ${tagNo}`, "log_stock_use", { tag: tagNo, runs: 6, what: "TEST team roping practice" });
});

test("marketplace: saved search with Undo; ad and status change wait for Confirm", async () => {
  test.setTimeout(300_000);
  await savedThenUndone("/market", "Save a search for barrel horses in Texas", "save_market_search", { kind: "horse_sale", words: "barrel", state: "TX" });

  const adTitle = `TEST saddle pad ${w.tag}`;
  const { card: adCard, log: ad } = await askOn("/market", "Post my saddle pad for 60", "post_listing",
    { kind: "tack", title: adTitle, description: "TEST ad, not real", price: 60, state: "TX", city: "Stephenville" }, "pending");
  expect(ad.result, "nothing saved before Confirm").toBeNull();
  const [{ n: before }] = await sql<{ n: number }>("select count(*)::int as n from horsegpt.listings where title = $1", [adTitle]);
  expect(before).toBe(0);
  await adCard.getByRole("button", { name: "Confirm" }).click();
  await expect(adCard).toHaveAttribute("data-status", "done", { timeout: 15_000 });
  const [listing] = await sql<{ id: string; status: string }>("select id, status from horsegpt.listings where title = $1", [adTitle]);
  expect(listing).toBeTruthy();

  const { card: soldCard } = await askOn("/market", "Mark it sold", "set_ad_status", { ad: adTitle, status: "sold" }, "pending");
  await soldCard.getByRole("button", { name: "Confirm" }).click();
  await expect(soldCard).toHaveAttribute("data-status", "done", { timeout: 15_000 });
  expect((await sql<{ status: string }>("select status from horsegpt.listings where id = $1", [listing.id]))[0].status).toBe("sold");
  await soldCard.getByRole("button", { name: "Undo" }).click();
  await expect(soldCard).toHaveAttribute("data-status", "undone", { timeout: 15_000 });
  expect((await sql<{ status: string }>("select status from horsegpt.listings where id = $1", [listing.id]))[0].status).toBe(listing.status);

  // Cancel path: a Confirm card that is cancelled saves nothing.
  const { card: cancelCard } = await askOn("/market", "Take it down", "set_ad_status", { ad: adTitle, status: "withdrawn" }, "pending");
  await cancelCard.getByRole("button", { name: "Cancel" }).click();
  await expect(cancelCard).toHaveAttribute("data-status", "cancelled", { timeout: 15_000 });
  expect((await sql<{ status: string }>("select status from horsegpt.listings where id = $1", [listing.id]))[0].status).toBe(listing.status);

  // Take the TEST ad itself back down with its own Undo.
  await page.goto(`/ai/do/${ad.id}`, { waitUntil: "networkidle" });
  const adOwn = page.getByTestId("agent-card").first();
  await adOwn.getByRole("button", { name: "Undo" }).click();
  await expect(adOwn).toHaveAttribute("data-status", "undone", { timeout: 15_000 });
  // A live ad is taken down (withdrawn); a draft is removed.
  const left = await sql<{ status: string }>("select status from horsegpt.listings where id = $1", [listing.id]);
  expect(left.length === 0 || left[0].status === "withdrawn", `ad after Undo: ${JSON.stringify(left)}`).toBe(true);
});

test("show entry waits for Confirm, then Undo scratches it", async () => {
  test.setTimeout(120_000);
  const { card } = await askOn("/events", "Enter my horse in the Open 4D", "enter_show",
    { event_slug: w.eventSlug, class_id: w.classId, horse: w.horse, start_pref: "none" }, "pending");
  const [{ n: before }] = await sql<{ n: number }>("select count(*)::int as n from horsegpt.entries where class_id = $1", [w.classId]);
  expect(before, "no entry before Confirm").toBe(0);
  await card.getByRole("button", { name: "Confirm" }).click();
  await expect(card).toHaveAttribute("data-status", "done", { timeout: 15_000 });
  const [entry] = await sql<{ id: string; status: string }>("select id, status from horsegpt.entries where class_id = $1", [w.classId]);
  expect(entry.status).not.toBe("scratched");
  await card.getByRole("button", { name: "Undo" }).click();
  await expect(card).toHaveAttribute("data-status", "undone", { timeout: 15_000 });
  expect((await sql<{ status: string }>("select status from horsegpt.entries where id = $1", [entry.id]))[0].status).toBe("scratched");
});

test("add_horse Undo removes the horse, and every AI action is covered here", async () => {
  test.setTimeout(120_000);
  // Undo the very first card: it lives in the activity list.
  const horseLog = (await sql<{ id: string; result: { id: string } }>(
    "select id, result from horsegpt.agent_actions where user_id = $1 and action = 'add_horse' and status = 'done'", [w.memberId]))[0];
  await page.goto(`/ai/do/${horseLog.id}`, { waitUntil: "networkidle" });
  const card = page.getByTestId("agent-card").first();
  await expect(card).toHaveAttribute("data-status", "done");
  await card.getByRole("button", { name: "Undo" }).click();
  await expect(card).toHaveAttribute("data-status", "undone", { timeout: 15_000 });
  expect(await rowCount("animals", horseLog.result.id)).toBe(0);

  // Every key in src/features/chat-ai/config/agent-actions/*.ts (read as text: those files are server-only).
  const dir = path.join(__dirname, "../../src/features/chat-ai/config/agent-actions");
  const src = readdirSync(dir).filter((f) => f.endsWith(".ts")).map((f) => readFileSync(path.join(dir, f), "utf8")).join("\n");
  const keys = [...src.matchAll(/^\s+key: "([a-z_]+)", label:/gm)].map((m) => m[1]);
  expect(keys.length).toBeGreaterThan(15);
  const missing = keys.filter((k) => !covered.has(k));
  expect(missing, "AI actions with no step in this test").toEqual([]);
});
