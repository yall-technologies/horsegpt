// Event visits, event video, timing-file publish and online auctions (group c): row-level security and function
// tests, run AS the signed-in role ("authenticated" with a JWT subject), never as the service key.
// Each check runs in a rolled-back transaction.
// Usage: DATABASE_URL=postgres://... node supabase/test/rls_c.mjs
import pg from "pg";
import { randomUUID } from "node:crypto";

const url = process.env.DATABASE_URL;
if (!url) throw new Error("DATABASE_URL is required");
const db = new pg.Client({ connectionString: url });
await db.connect();

let passed = 0;
const failures = [];
async function check(name, fn) {
  await db.query("begin");
  try {
    await fn();
    passed++;
    console.log("ok   -", name);
  } catch (e) {
    failures.push(name);
    console.log("FAIL -", name, "\n      ", e.message);
  } finally {
    await db.query("rollback");
  }
}
async function as(role, uid) {
  await db.query("reset role");
  await db.query(`select set_config('request.jwt.claims', $1, true)`, [uid ? JSON.stringify({ sub: uid, role }) : ""]);
  await db.query(`set local role ${role}`);
}
async function asOwner() {
  await db.query("reset role");
  await db.query(`select set_config('request.jwt.claims', '', true)`);
}
async function mustFail(sql, params, pattern) {
  await db.query("savepoint s");
  try {
    await db.query(sql, params);
  } catch (e) {
    await db.query("rollback to savepoint s");
    if (pattern && !pattern.test(e.message)) throw new Error(`failed for the wrong reason: ${e.message}`);
    return;
  }
  throw new Error(`expected failure but it worked: ${sql}`);
}
async function member() {
  const email = `${randomUUID()}@example.test`;
  const r = await db.query(`insert into horsegpt.invite_links (invitee_email_hash) values (horsegpt.email_hash($1)) returning code`, [email]);
  const id = randomUUID();
  const meta = { invite_code: r.rows[0].code, first_name: "Sample", last_name: "Member", residence_state: "TX", is_18_plus: true };
  await db.query(`insert into auth.users (id, email, raw_user_meta_data) values ($1, $2, $3)`, [id, email, meta]);
  return { id, email };
}
const rows = async (sql, p = []) => (await db.query(sql, p)).rows;
const one = async (sql, p = []) => (await db.query(sql, p)).rows[0];
const cnt = async (sql, p = []) => Number((await db.query(sql, p)).rows[0].n);
function eq(got, want, msg) {
  if (JSON.stringify(got) !== JSON.stringify(want)) throw new Error(`${msg}: got ${JSON.stringify(got)}, want ${JSON.stringify(want)}`);
}
function ok(cond, msg) { if (!cond) throw new Error(msg); }

// Online auctions were cut from 20261216330000 (switched off until they ship): test them only when the tables exist.
const HAS_AUCTIONS = (await db.query(`select to_regclass('horsegpt.event_auction_lots') is not null as x`)).rows[0].x;
if (!HAS_AUCTIONS) console.log("skip - online auction tables are not in the migrations (switched off)");
const TABLES = ["event_ticket_types", "event_visit_info", "venue_map_pins", "event_saves", "event_streams",
  ...(HAS_AUCTIONS ? ["event_auction_lots", "event_auction_bids"] : [])];

// P an approved producer with a published event (and a draft one), M and N members, X a stranger member.
async function world() {
  await asOwner();
  const [P, M, N, X] = [await member(), await member(), await member(), await member()];
  await db.query(`insert into horsegpt.producer_applications (user_id, org_name, status) values ($1, 'Sample Productions', 'approved')`, [P.id]);
  await as("authenticated", P.id);
  const ev = (await one(`insert into horsegpt.events (name, slug, starts_on, status, city, state) values
    ('Sample Winter Series', $1, current_date + 3, 'published', 'Sample Town', 'TX') returning id`, ["winter-" + randomUUID().slice(0, 8)])).id;
  const draft = (await one(`insert into horsegpt.events (name, slug, starts_on) values ('Sample Draft Show', $1, current_date + 30) returning id`,
    ["draft-" + randomUUID().slice(0, 8)])).id;
  const cls = (await one(`insert into horsegpt.classes (event_id, name) values ($1, 'Open 4D') returning id`, [ev])).id;
  return { P, M, N, X, ev, draft, cls };
}

// A lot by seller S, open now, ending in `endsIn` minutes (set as owner so the 1-hour minimum doesn't apply).
async function lot(S, o = {}) {
  await as("authenticated", S.id);
  const id = (await one(`insert into horsegpt.event_auction_lots (kind, title, starting_cents, increment_cents, reserve_cents, starts_at, ends_at)
    values ('horse', 'Sample gelding', $1, $2, $3, now() - interval '1 hour', now() + interval '3 days') returning id`,
    [o.start ?? 100000, o.step ?? 5000, o.reserve ?? null])).id;
  if (o.endsIn != null) {
    await asOwner();
    await db.query(`select set_config('horsegpt.auction_internal', 'on', true)`);
    await db.query(`update horsegpt.event_auction_lots set ends_at = now() + make_interval(secs => $2), original_ends_at = now() + make_interval(secs => $2) where id = $1`,
      [id, o.endsIn * 60]);
    await db.query(`select set_config('horsegpt.auction_internal', 'off', true)`);
  }
  return id;
}
const bid = (lotId, cents) => one(`select * from horsegpt.auction_place_bid($1, $2)`, [lotId, cents]);

// ---------------------------------------------------------------------------
await check("every new table has row-level security on and forced", async () => {
  await asOwner();
  const r = await rows(`select relname, relrowsecurity and relforcerowsecurity f from pg_class
    where relnamespace = 'horsegpt'::regnamespace and relname = any ($1)`, [TABLES]);
  eq(r.length, TABLES.length, "tables found");
  for (const t of r) ok(t.f, `${t.relname} not forced`);
});

await check("signed-out visitors read no new table and run no new function", async () => {
  await as("anon", null);
  for (const t of TABLES) await mustFail(`select 1 from horsegpt.${t} limit 1`, [], /permission denied/);
  const z = "00000000-0000-0000-0000-000000000000";
  const auctionFns = HAS_AUCTIONS ? [`horsegpt.auction_place_bid('${z}', 100)`, `horsegpt.auction_close('${z}')`, `horsegpt.auction_contact('${z}')`,
    `horsegpt.auction_bid_history('${z}')`, `horsegpt.auction_close_due()`] : [];
  for (const f of [...auctionFns, `horsegpt.timing_upload_publish('${z}', 'x')`]) {
    await mustFail(`select * from ${f}`, [], /permission denied/);
  }
});

await check("visit: producer adds tickets, visit info, map pins; members read; strangers can't write; drafts stay hidden", async () => {
  const w = await world();
  await as("authenticated", w.P.id);
  await db.query(`insert into horsegpt.event_ticket_types (event_id, name, price_cents, sale, buy_url) values ($1, 'Adult day pass', 1500, 'link', 'https://tickets.example.test/s')`, [w.ev]);
  await db.query(`insert into horsegpt.event_ticket_types (event_id, name, sale) values ($1, 'Kids under 6', 'free')`, [w.ev]);
  await mustFail(`insert into horsegpt.event_ticket_types (event_id, name, price_cents, sale) values ($1, 'No link', 1500, 'link')`, [w.ev], /event_ticket_types_link/);
  await db.query(`insert into horsegpt.event_visit_info (event_id, parking, food) values ($1, 'Free parking by the north gate', 'Concession by the main arena')`, [w.ev]);
  await db.query(`update horsegpt.events set venue_map_path = $2 where id = $1`, [w.ev, `${w.P.id}/map.png`]);
  await db.query(`insert into horsegpt.venue_map_pins (event_id, kind, label, x, y) values ($1, 'ring', 'Main arena', 40, 50), ($1, 'first_aid', 'First aid', 10, 20)`, [w.ev]);
  await mustFail(`insert into horsegpt.venue_map_pins (event_id, kind, label, x, y) values ($1, 'ring', 'Off map', 140, 50)`, [w.ev], /check/);
  await db.query(`insert into horsegpt.event_ticket_types (event_id, name, sale) values ($1, 'Draft ticket', 'free')`, [w.draft]);
  await as("authenticated", w.M.id);
  eq(await cnt(`select count(*) n from horsegpt.event_ticket_types where event_id = $1`, [w.ev]), 2, "member sees tickets");
  eq((await one(`select parking from horsegpt.event_visit_info where event_id = $1`, [w.ev])).parking, "Free parking by the north gate", "visit info");
  eq(await cnt(`select count(*) n from horsegpt.venue_map_pins where event_id = $1`, [w.ev]), 2, "pins");
  eq(await cnt(`select count(*) n from horsegpt.event_ticket_types where event_id = $1`, [w.draft]), 0, "draft hidden");
  await mustFail(`insert into horsegpt.event_ticket_types (event_id, name, sale) values ($1, 'Fake', 'free')`, [w.ev], /row-level security/);
  await mustFail(`insert into horsegpt.venue_map_pins (event_id, kind, label, x, y) values ($1, 'food', 'Fake', 1, 1)`, [w.ev], /row-level security/);
  eq((await rows(`update horsegpt.event_visit_info set parking = 'hacked' where event_id = $1 returning 1`, [w.ev])).length, 0, "stranger update");
  eq((await rows(`delete from horsegpt.venue_map_pins where event_id = $1 returning 1`, [w.ev])).length, 0, "stranger delete");
  eq((await rows(`update horsegpt.events set venue_map_path = 'x/y.png' where id = $1 returning 1`, [w.ev])).length, 0, "stranger map change");
  eq((await one(`select venue_map_path from horsegpt.events where id = $1`, [w.ev])).venue_map_path, `${w.P.id}/map.png`, "map path kept");
});

await check("saves: a member saves and unsaves; nobody else sees it; drafts can't be saved", async () => {
  const w = await world();
  await as("authenticated", w.M.id);
  await db.query(`insert into horsegpt.event_saves (event_id) values ($1)`, [w.ev]);
  await mustFail(`insert into horsegpt.event_saves (event_id) values ($1)`, [w.draft], /row-level security/);
  await mustFail(`insert into horsegpt.event_saves (event_id, user_id) values ($1, $2)`, [w.ev, w.X.id], /permission denied/);
  eq(await cnt(`select count(*) n from horsegpt.event_saves`), 1, "own save");
  await as("authenticated", w.P.id);
  eq(await cnt(`select count(*) n from horsegpt.event_saves`), 0, "producer can't see saves");
  await as("authenticated", w.M.id);
  await db.query(`delete from horsegpt.event_saves where event_id = $1`, [w.ev]);
  eq(await cnt(`select count(*) n from horsegpt.event_saves`), 0, "unsaved");
});

await check("video: producer adds live and replay links (class must be this event's); members read; strangers can't", async () => {
  const w = await world();
  await as("authenticated", w.P.id);
  await db.query(`insert into horsegpt.event_streams (event_id, class_id, title, kind, url, is_live) values ($1, $2, 'Main arena live', 'live', 'https://www.youtube.com/watch?v=abcDEF12345', true)`, [w.ev, w.cls]);
  await db.query(`insert into horsegpt.event_streams (event_id, title, kind, url, day) values ($1, 'Day 1 replay', 'replay', 'https://vimeo.com/123456789', current_date)`, [w.ev]);
  await mustFail(`insert into horsegpt.event_streams (event_id, title, kind, url, is_live) values ($1, 'x', 'replay', 'https://vimeo.com/1', true)`, [w.ev], /replay_not_live/);
  const other = (await one(`select id from horsegpt.classes where event_id = $1`, [w.ev])).id;
  const cls2 = (await one(`insert into horsegpt.classes (event_id, name) values ($1, 'Draft class') returning id`, [w.draft])).id;
  ok(other, "class");
  await mustFail(`insert into horsegpt.event_streams (event_id, class_id, title, url) values ($1, $2, 'Wrong class', 'https://youtu.be/abcDEF12345')`, [w.ev, cls2], /row-level security/);
  await mustFail(`insert into horsegpt.event_streams (event_id, title, url) values ($1, 'Plain http', 'http://youtu.be/abcDEF12345')`, [w.ev], /check/);
  await as("authenticated", w.M.id);
  eq((await rows(`select title from horsegpt.event_streams where kind = 'live' and is_live`)).map((r) => r.title), ["Main arena live"], "live now");
  await mustFail(`insert into horsegpt.event_streams (event_id, title, url) values ($1, 'Fake', 'https://youtu.be/abcDEF12345')`, [w.ev], /row-level security/);
  eq((await rows(`update horsegpt.event_streams set is_live = false returning 1`)).length, 0, "stranger can't switch off");
});

await check("timing file: the event runner stages rows, confirms and publishes through the results door; strangers can't", async () => {
  const w = await world();
  await as("authenticated", w.P.id);
  const up = (await one(`insert into horsegpt.result_uploads (event_id, file_name, format) values ($1, 'timer.txt', 'other') returning id`, [w.ev])).id;
  await db.query(`insert into horsegpt.result_upload_rows (upload_id, row_no, class_id, place, horse_name, rider_name, time_text, time_seconds, back_number, run_order)
    values ($1, 1, $2, 1, 'SAMPLE HORSE A', 'Sample Rider One', '14.901', 14.901, '112', 4), ($1, 2, $2, 2, 'SAMPLE HORSE B', 'Sample Rider Two', '15.234', 15.234, '118', 1),
           ($1, 3, $2, null, 'SAMPLE HORSE C', 'Sample Rider Three', 'NT', null, '121', 3)`, [up, w.cls]);
  await db.query(`update horsegpt.result_upload_rows set no_time_code = 'NT' where upload_id = $1 and row_no = 3`, [up]);
  await as("authenticated", w.X.id);
  await mustFail(`select horsegpt.timing_upload_publish($1, 'Sample Producer')`, [up], /HG_NOT_ALLOWED/);
  await mustFail(`insert into horsegpt.result_upload_rows (upload_id, row_no) values ($1, 9)`, [up], /row-level security/);
  await as("authenticated", w.P.id);
  await mustFail(`select horsegpt.timing_upload_publish($1, ' ')`, [up], /HG_NAME_NEEDED/);
  eq((await one(`select horsegpt.timing_upload_publish($1, 'Sample Producer') r`, [up])).r, "published", "published");
  const res = await rows(`select place, horse_name, time_text, no_time_code, status from horsegpt.results where upload_id = $1 order by run_order`, [up]);
  eq(res.map((r) => [r.place, r.horse_name, r.status]), [[2, "SAMPLE HORSE B", "official"], [null, "SAMPLE HORSE C", "official"], [1, "SAMPLE HORSE A", "official"]], "results");
  await mustFail(`select horsegpt.timing_upload_publish($1, 'Sample Producer')`, [up], /HG_BAD_STATUS/);
});

if (HAS_AUCTIONS) await check("auction: bid rules are enforced in the database (start, step, own lot, already high, closed, too high)", async () => {
  const w = await world();
  const L = await lot(w.P, { start: 100000, step: 5000 });
  await as("authenticated", w.M.id);
  await mustFail(`select * from horsegpt.auction_place_bid($1, 99999)`, [L], /HG_AUCTION_TOO_LOW: 100000/);
  eq(Number((await bid(L, 100000)).high_bid_cents), 100000, "first bid");
  await mustFail(`select * from horsegpt.auction_place_bid($1, 200000)`, [L], /HG_AUCTION_ALREADY_HIGH/);
  await as("authenticated", w.N.id);
  await mustFail(`select * from horsegpt.auction_place_bid($1, 104999)`, [L], /HG_AUCTION_TOO_LOW: 105000/);
  await mustFail(`select * from horsegpt.auction_place_bid($1, 1000000001)`, [L], /HG_AUCTION_TOO_HIGH/);
  eq((await bid(L, 105000)).bid_count, 2, "second bid");
  await as("authenticated", w.P.id);
  await mustFail(`select * from horsegpt.auction_place_bid($1, 500000)`, [L], /HG_AUCTION_OWN_LOT/);
  await as("authenticated", w.M.id);
  await mustFail(`insert into horsegpt.event_auction_bids (lot_id, bidder_id, amount_cents) values ($1, $2, 9999999)`, [L, w.M.id], /permission denied/);
  await mustFail(`update horsegpt.event_auction_lots set high_bid_cents = 1`, [], /permission denied/);
  const n = await one(`select title, link from horsegpt.notifications where user_id = $1 and kind = 'auction_outbid'`, [w.M.id]);
  eq([n.title, n.link], ["You were outbid on Sample gelding", `/auctions/${L}`], "outbid notice");
  eq((await rows(`select bidder_label, is_me from horsegpt.auction_bid_history($1)`, [L])).map((r) => [r.bidder_label, r.is_me]),
    [["Bidder 2", false], ["Bidder 1", true]], "history without names");
  await as("authenticated", w.N.id);
  eq(await cnt(`select count(*) n from horsegpt.event_auction_bids`), 1, "bidders see only their own bid rows");
  await as("authenticated", w.P.id);
  eq(await cnt(`select count(*) n from horsegpt.event_auction_bids`), 2, "seller sees all bids");
});

if (HAS_AUCTIONS) await check("auction: seller can't change prices, times or cancel after the first bid; can before", async () => {
  const w = await world();
  const L = await lot(w.P);
  await as("authenticated", w.P.id);
  await db.query(`update horsegpt.event_auction_lots set reserve_cents = 200000, description = 'Sound, sane' where id = $1`, [L]);
  await mustFail(`update horsegpt.event_auction_lots set bid_count = 5 where id = $1`, [L], /permission denied/);
  await as("authenticated", w.M.id);
  await bid(L, 100000);
  eq((await rows(`update horsegpt.event_auction_lots set title = 'Mine now' where id = $1 returning 1`, [L])).length, 0, "stranger can't edit");
  await as("authenticated", w.P.id);
  await mustFail(`update horsegpt.event_auction_lots set reserve_cents = 900000 where id = $1`, [L], /HG_AUCTION_HAS_BIDS/);
  await mustFail(`update horsegpt.event_auction_lots set status = 'cancelled' where id = $1`, [L], /HG_AUCTION_HAS_BIDS/);
  eq((await rows(`delete from horsegpt.event_auction_lots where id = $1 returning 1`, [L])).length, 0, "no delete after bids");
  eq(await cnt(`select count(*) n from horsegpt.event_auction_lots where id = $1`, [L]), 1, "not deleted after bids");
  await db.query(`update horsegpt.event_auction_lots set description = 'Sound, sane, loads' where id = $1`, [L]);
  const L2 = await lot(w.P);
  await as("authenticated", w.P.id);
  await db.query(`update horsegpt.event_auction_lots set status = 'cancelled' where id = $1`, [L2]);
  await mustFail(`update horsegpt.event_auction_lots set status = 'active' where id = $1`, [L2], /HG_AUCTION_CLOSED/);
  await mustFail(`insert into horsegpt.event_auction_lots (title, starting_cents, increment_cents, starts_at, ends_at) values ('Too short', 100, 100, now(), now() + interval '10 minutes')`, [], /HG_AUCTION_BAD_TIMES/);
  await mustFail(`insert into horsegpt.event_auction_lots (title, starting_cents, increment_cents, starts_at, ends_at, photo_paths) values ('Bad photo', 100, 100, now(), now() + interval '2 hours', array['someone-else/x.jpg'])`, [], /HG_AUCTION_BAD_PHOTO/);
});

if (HAS_AUCTIONS) await check("auction: soft close pushes the end out on a late bid", async () => {
  const w = await world();
  const L = await lot(w.P, { endsIn: 1 });
  await as("authenticated", w.M.id);
  const before = (await one(`select ends_at from horsegpt.event_auction_lots where id = $1`, [L])).ends_at;
  const r = await bid(L, 100000);
  ok(r.extended === true, "extended");
  ok(new Date(r.ends_at) > new Date(before), "later end");
});

if (HAS_AUCTIONS) await check("auction: closing names the winner when the reserve is met; contact shows only to winner and seller", async () => {
  const w = await world();
  const L = await lot(w.P, { reserve: 150000 });
  const L2 = await lot(w.P, { reserve: 500000 });
  await as("authenticated", w.M.id);
  await bid(L, 100000);
  await bid(L2, 100000);
  await as("authenticated", w.N.id);
  await bid(L, 160000);
  await asOwner();
  await db.query(`select set_config('horsegpt.auction_internal', 'on', true)`);
  await db.query(`update horsegpt.event_auction_lots set ends_at = now() - interval '1 second' where id in ($1, $2)`, [L, L2]);
  await db.query(`select set_config('horsegpt.auction_internal', 'off', true)`);
  await as("authenticated", w.X.id);
  await mustFail(`select * from horsegpt.auction_place_bid($1, 900000)`, [L], /HG_AUCTION_NOT_OPEN/);
  eq((await one(`select horsegpt.auction_close($1) r`, [L])).r, "sold", "sold");
  eq((await one(`select horsegpt.auction_close($1) r`, [L2])).r, "no_sale", "reserve not met");
  eq(await cnt(`select count(*) n from horsegpt.auction_contact($1)`, [L]), 0, "stranger gets no contact");
  await as("authenticated", w.N.id);
  const c = await one(`select role, member_no from horsegpt.auction_contact($1)`, [L]);
  eq(c.role, "seller", "winner sees seller");
  ok(Number(c.member_no) > 0, "seller member number");
  eq((await one(`select kind from horsegpt.notifications where user_id = $1 and ref_id = $2 order by created_at desc limit 1`, [w.N.id, L])).kind, "auction_won", "won notice");
  await as("authenticated", w.P.id);
  eq((await one(`select role from horsegpt.auction_contact($1)`, [L])).role, "winner", "seller sees winner");
  eq(await cnt(`select count(*) n from horsegpt.auction_contact($1)`, [L2]), 0, "no contact when not sold");
  await as("authenticated", w.M.id);
  eq(await cnt(`select count(*) n from horsegpt.auction_contact($1)`, [L]), 0, "losing bidder gets no contact");
});

await db.end();
console.log(`\n${passed} passed, ${failures.length} failed`);
if (failures.length) process.exit(1);
