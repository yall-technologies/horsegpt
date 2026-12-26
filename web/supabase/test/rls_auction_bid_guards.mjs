// A bid needs a card hold, bidders tied to the seller are flagged for staff, and price changes are sent at once (migration 20261224135000).
// Usage: DATABASE_URL=postgres://... node supabase/test/rls_auction_bid_guards.mjs
import pg from "pg";
import { randomUUID } from "node:crypto";

const url = process.env.DATABASE_URL;
if (!url) throw new Error("DATABASE_URL is required");
const db = new pg.Client({ connectionString: url });
await db.connect();

let passed = 0;
const failures = [];
const assert = (c, m) => { if (!c) throw new Error(m); };
const one = async (sql, p = []) => (await db.query(sql, p)).rows[0];
async function check(name, fn) {
  await db.query("begin");
  try { await fn(); passed++; console.log("ok   -", name); }
  catch (e) { failures.push(name); console.log("FAIL -", name, "\n      ", e.message); }
  finally { await db.query("rollback"); }
}
async function asOwner() {
  await db.query("reset role");
  await db.query(`select set_config('request.jwt.claims', '', true)`);
}
async function as(uid) {
  await asOwner();
  await db.query(`select set_config('request.jwt.claims', $1, true)`, [JSON.stringify({ sub: uid, role: "authenticated" })]);
  await db.query("set local role authenticated");
}
async function refusal(sql, params) {
  await db.query("savepoint s");
  try { await db.query(sql, params); return null; }
  catch (e) { return e.message; }
  finally { await db.query("rollback to savepoint s"); }
}
async function member() {
  await asOwner();
  const id = randomUUID();
  const email = `${id}@example.test`;
  const { code } = await one(`insert into horsegpt.invite_links (invitee_email_hash) values (horsegpt.email_hash($1)) returning code`, [email]);
  await db.query(`insert into auth.users (id, email, raw_user_meta_data) values ($1, $2, $3)`,
    [id, email, { invite_code: code, first_name: "Test", last_name: "Rider", residence_state: "UT", is_18_plus: true }]);
  return id;
}
async function admin() {
  const id = await member();
  await db.query(`insert into horsegpt.admins (user_id) values ($1)`, [id]);
  return id;
}

const BID = `select * from horsegpt.place_bid($1, $2, $3)`;
const setting = async (key, value) => { await asOwner(); await db.query(`update horsegpt.system_settings set value = to_jsonb($2::text) where key = $1`, [key, value]); };

async function sale(host, animal = null) {
  await setting("auction_card_hold", "on"); // it starts off, until real card payments are on
  const ad = randomUUID();
  await db.query(`insert into horsegpt.listings (id, seller_id, kind, status, title, price_cents, photos, animal_id)
    values ($1, $2, 'horse_sale', 'active', 'Bay gelding', 100, $4, $3)`, [ad, host, animal, JSON.stringify([{ path: `${host}/1.jpg` }])]);
  const { id: auction } = await one(`insert into horsegpt.auctions (host_id, title, starts_at, ends_at, status)
    values ($1, 'Fall sale', now() - interval '1 hour', now() + interval '1 day', 'live') returning id`, [host]);
  const { id: lot } = await one(`insert into horsegpt.auction_lots (auction_id, listing_id, lot_no, opening_cents, increment_cents, ends_at)
    values ($1, $2, 1, 100000, 10000, now() + interval '2 hours') returning id`, [auction, ad]);
  return { auction, lot };
}
async function hold(uid, auction, pi = `pi_${randomUUID().replaceAll("-", "")}`) {
  await asOwner();
  await db.query(`select horsegpt.svc_auction_hold_save($1, $2, $3, 10000)`, [uid, auction, pi]);
  return pi;
}
async function bid(uid, s, cents, max = null) {
  await hold(uid, s.auction);
  await as(uid);
  return one(BID, [s.lot, cents, max]);
}
async function horse(owner) {
  await as(owner);
  return (await one(`insert into horsegpt.animals (name, species) values ('Test horse', 'horse') returning id`)).id;
}
const ties = async (lot) => { await asOwner(); return (await one(`select ties from horsegpt.auction_bid_flags where lot_id = $1`, [lot]))?.ties ?? []; };

await check("no hold, no bid: nothing is written; with a hold the same bid goes in", async () => {
  const [host, a] = [await member(), await member()];
  const s = await sale(host);
  await as(a);
  assert(/HG_CARD_HOLD/.test(await refusal(BID, [s.lot, 100000, null])), "refused without a hold");
  const st = await one(`select * from horsegpt.auction_hold_state($1)`, [s.auction]);
  assert(st.needed && !st.held && st.hold_cents === 10000, `state ${JSON.stringify(st)}`);
  await asOwner();
  assert((await one(`select bid_count from horsegpt.auction_lots where id = $1`, [s.lot])).bid_count === 0, "no bid written");
  assert((await bid(a, s, 100000)).you_lead, "bid goes in with a hold");
});

await check("a hold counts for one member, one sale, until it runs out or is let go", async () => {
  const [host, a, b] = [await member(), await member(), await member()];
  const [s, other] = [await sale(host), await sale(host)];
  const pi = await hold(a, other.auction);
  await as(a);
  assert(/HG_CARD_HOLD/.test(await refusal(BID, [s.lot, 100000, null])), "another sale's hold");
  await as(b);
  assert(/HG_CARD_HOLD/.test(await refusal(BID, [other.lot, 100000, null])), "another member's hold");
  await asOwner();
  await db.query(`update horsegpt.auction_card_holds set held_until = now() - interval '1 second' where payment_intent_id = $1`, [pi]);
  assert((await db.query(`select * from horsegpt.svc_auction_holds_due(500) where payment_intent_id = $1`, [pi])).rowCount === 1, "run-out hold is due to be let go");
  await as(a);
  assert(/HG_CARD_HOLD/.test(await refusal(BID, [other.lot, 100000, null])), "run-out hold");
  const pi2 = await hold(a, other.auction);
  await db.query(`select horsegpt.svc_auction_hold_released($1)`, [pi2]);
  await as(a);
  assert(/HG_CARD_HOLD/.test(await refusal(BID, [other.lot, 100000, null])), "released hold");
});

await check("a leader whose hold ran out never blocks the next bidder", async () => {
  const [host, a, b] = [await member(), await member(), await member()];
  const s = await sale(host);
  await bid(a, s, 100000, 300000);
  await asOwner();
  await db.query(`update horsegpt.auction_card_holds set held_until = now() - interval '1 second' where bidder_id = $1`, [a]);
  const r = await bid(b, s, 150000);
  assert(Number(r.current_cents) === 160000 && !r.you_lead, "the leader's top bid still answers");
});

await check("holds are let go when the sale ends, not before; the switch turns the need off", async () => {
  const [host, a, b] = [await member(), await member(), await member()];
  const s = await sale(host);
  const pi = await hold(a, s.auction);
  const due = async () => (await db.query(`select * from horsegpt.svc_auction_holds_due(500) where payment_intent_id = $1`, [pi])).rowCount;
  assert(await due() === 0, "not while the sale is live");
  await db.query(`update horsegpt.auctions set status = 'closed' where id = $1`, [s.auction]);
  assert(await due() === 1, "due once closed");
  const t = await sale(host);
  await setting("auction_card_hold", "off");
  await as(b);
  assert((await one(BID, [t.lot, 100000, null])).you_lead, "off: no hold needed");
});

await check("members can't write holds or flags, read others', or probe who is tied to whom", async () => {
  const [host, a, b] = [await member(), await member(), await member()];
  const s = await sale(host);
  await hold(a, s.auction);
  await as(b);
  assert((await db.query(`select 1 from horsegpt.auction_card_holds`)).rowCount === 0, "others' holds hidden");
  await as(a);
  assert((await db.query(`select 1 from horsegpt.auction_card_holds`)).rowCount === 1, "own hold shown");
  for (const q of [`update horsegpt.auction_card_holds set held_until = now() + interval '9 days'`,
    `insert into horsegpt.auction_card_holds (auction_id, bidder_id, payment_intent_id, hold_cents, held_until) values ('${s.auction}', '${a}', 'pi_forged1', 1, now())`,
    `select horsegpt.svc_auction_hold_save('${a}', '${s.auction}', 'pi_forged1', 1)`, `select horsegpt.auction_ties('${a}', '${host}', null)`,
    `select * from horsegpt.svc_auction_holds_due(5)`, `select horsegpt.svc_auction_hold_released('pi_x')`]) {
    assert(/permission denied/.test(await refusal(q, [])), q);
  }
  assert((await db.query(`select 1 from horsegpt.auction_bid_flags`)).rowCount === 0, "flags hidden");
});

await check("co-owner, trainer and barn mate bids are flagged and still count; a stranger's and a vet's are not", async () => {
  const [host, co, trainer, mate, vet, stranger] = [await member(), await member(), await member(), await member(), await member(), await member()];
  const animal = await horse(host);
  await asOwner();
  const { id: barn } = await one(`insert into horsegpt.profiles (owner_id, name, kind, slug) values ($1, 'Test barn', 'farm', $2) returning id`, [await member(), `t${randomUUID().slice(0, 8)}`]);
  await db.query(`insert into horsegpt.horse_ownership_shares (animal_id, user_id, share_bps) values ($1, $2, 5000)`, [animal, co]);
  await db.query(`insert into horsegpt.horse_shares (animal_id, user_id, role) values ($1, $2, 'trainer')`, [animal, trainer]);
  await db.query(`insert into horsegpt.barn_members (barn_id, user_id, role, accepted_at) values ($1, $2, 'client', now()), ($1, $3, 'client', now()), ($1, $4, 'vet', now())`, [barn, host, mate, vet]);
  for (const [who, want] of [[co, "owns_this_horse"], [trainer, "cares_for_this_horse"], [mate, "same_barn"], [vet, ""], [stranger, ""]]) {
    const s = await sale(host, animal);
    assert((await bid(who, s, 100000)).you_lead, "the bid counts");
    const got = (await ties(s.lot)).join();
    assert(got === want, `wanted "${want}", got "${got}"`);
  }
});

await check("ties are read from the record links: a horse owned together, horses boarded at one place", async () => {
  const [host, co, mate] = [await member(), await member(), await member()];
  await asOwner();
  const person = async (u) => (await one(`select thing_uuid id from ident.things where owner_user_id = $1 and entity_type = 'person' limit 1`, [u])).id;
  const thing = async (type) => (await one(`insert into ident.things (entity_type, home_table, home_key) values ($1, 'test', $2) returning thing_uuid id`, [type, randomUUID()])).id;
  const link = (f, ft, rel, t, tt) => db.query(`insert into core.graph_edges (from_uuid, from_type, relation_type, to_uuid, to_type, provenance_kind) values ($1, $2, $3, $4, $5, 'given')`, [f, ft, rel, t, tt]);
  const [h1, h2, h3, place] = [await thing("animal"), await thing("animal"), await thing("animal"), await thing("place_venue")];
  await link(h1, "animal", "owned_by", await person(host), "person");
  await link(h1, "animal", "owned_by", await person(co), "person");
  await link(h2, "animal", "owned_by", await person(host), "person");
  await link(h3, "animal", "owned_by", await person(mate), "person");
  await link(h2, "animal", "boards_at", place, "place_venue");
  await link(h3, "animal", "boards_at", place, "place_venue");
  for (const [who, want] of [[co, "owns_a_horse_together"], [mate, "same_barn"]]) {
    const s = await sale(host);
    await bid(who, s, 100000);
    assert((await ties(s.lot)).includes(want), `${want}: ${await ties(s.lot)}`);
  }
});

await check("staff clear a flag or stop the lot; a stopped lot takes no bids, everyone is told and it is logged", async () => {
  const [host, co, other, boss] = [await member(), await member(), await member(), await admin()];
  const animal = await horse(host);
  await asOwner();
  await db.query(`insert into horsegpt.horse_ownership_shares (animal_id, user_id, share_bps) values ($1, $2, 5000)`, [animal, co]);
  const s = await sale(host, animal);
  await bid(co, s, 100000);
  await bid(other, s, 200000);
  await asOwner();
  const { id } = await one(`select id from horsegpt.auction_bid_flags where lot_id = $1`, [s.lot]);
  const DECIDE = `select horsegpt.admin_bid_flag_decide($1, $2, 'Owner bidding on their own horse to raise it')`;
  await as(co);
  assert(/Only an admin/.test(await refusal(DECIDE, [id, "clear"])), "members can't decide");
  await as(boss);
  await db.query(DECIDE, [id, "stop"]);
  assert(/HG_NOT_OPEN/.test(await refusal(DECIDE, [id, "clear"])), "decided once");
  await asOwner();
  assert((await one(`select status from horsegpt.auction_lots where id = $1`, [s.lot])).status === "withdrawn", "lot stopped");
  const told = await one(`select count(distinct user_id)::int n from horsegpt.notifications where kind = 'auction_lot_stopped' and user_id = any ($1)`, [[host, co, other]]);
  assert(told.n === 3, `told ${told.n} of 3`);
  assert((await one(`select count(*)::int n from horsegpt.audit_log where action = 'auction_bid_flag_stop' and target_id = $1`, [s.lot])).n === 1, "logged");
  await as(other);
  assert(/HG_LOT_CLOSED/.test(await refusal(BID, [s.lot, 300000, null])), "no more bids");
});

await check("a new price is sent to the sale's own channel, without who bid; only people who can see the sale may listen", async () => {
  const [host, a, out] = [await member(), await member(), await member()];
  await asOwner();
  await db.query(`create schema if not exists realtime; create temp table sent (payload jsonb, event text, topic text, private boolean) on commit drop;
    create or replace function realtime.send(payload jsonb, event text, topic text, private boolean default true) returns void language sql as $$ insert into pg_temp.sent values (payload, event, topic, private) $$`);
  const s = await sale(host);
  await bid(a, s, 100000);
  await asOwner();
  const m = await one(`select * from sent where topic = $1`, [`auction:${s.auction}`]);
  assert(m?.private && m.payload.current_cents === 100000 && m.payload.bid_count === 1, `sent ${JSON.stringify(m)}`);
  assert(Object.keys(m.payload).sort().join() === "bid_count,current_cents,ends_at,lot_id,status", "nothing about the bidder");
  const can = async (uid, topic) => { await as(uid); return (await one(`select horsegpt.can_watch_auction($1) ok`, [topic])).ok; };
  assert(await can(a, `auction:${s.auction}`), "a viewer may listen");
  assert(!(await can(a, "auction:nope")) && !(await can(a, s.auction)), "only sale channels");
  await as(out);
  await db.query(`insert into horsegpt.blocks (blocked) values ($1)`, [host]);
  assert(!(await can(out, `auction:${s.auction}`)), "someone blocked may not");
});

await db.end();
console.log(`${passed} passed, ${failures.length} failed`);
if (failures.length) process.exit(1);
