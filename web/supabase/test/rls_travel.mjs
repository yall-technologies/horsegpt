// Travel: who can see and change a trip, a haul request, reviews, places to stop, trucks and trailers, the roadside card and weather places.
import { randomUUID } from "node:crypto";
import {
  ADD, ANSWER, DO, SEND, SHARED, admin, as, asOwner, assert, check, count, db, horse, member, off, one, post, refusal, says, setting, told, trip, finish,
} from "./harness/travel-helpers.mjs";

await check("a trip is its owner's until someone is asked and says yes; strangers see and change nothing", async () => {
  const [me, driver, stranger] = [await member(), await member(), await member()];
  const h = await horse(me); const t = await trip(me, [h]);
  await as(me); await db.query(`insert into horsegpt.trip_stops (trip_id, name, reason, confirmation) values ($1, 'Sample layover', 'overnight', 'AB12')`, [t]);
  await db.query(`insert into horsegpt.trip_horses (trip_id, animal_id, horse_name, feed_notes) values ($1, $2, 'Dusty', 'Two flakes')`, [t, h]);
  await db.query(ADD, [t, driver, null, "driver"]);
  await as(driver);
  let s = (await one(SHARED, [t])).t;
  assert(s?.status === "invited" && !("notes" in s) && !("stops" in s), "an unanswered invite shows more than the headline");
  assert(await count(`select 1 from horsegpt.trip_stops`) === 0, "stops show before saying yes");
  await db.query(ANSWER, [t, true]); s = (await one(SHARED, [t])).t;
  assert(s.notes === "Gate code 1234" && s.stops[0].confirmation === "AB12" && s.horses[0].feed_notes === "Two flakes", "the driver can't see what they need");
  await says(ADD, [t, stranger, null, "driver"], "HG_NOT_YOURS", "a driver added people");
  assert(await count(`update horsegpt.trip_stops set name = 'Mine' where trip_id = $1`, [t]) === 0, "a driver changed the plan");
  await as(stranger);
  assert((await one(SHARED, [t]))?.t == null && await count(`select 1 from horsegpt.trip_horses`) === 0 && await count(`select 1 from horsegpt.trip_people`) === 0, "a stranger read the trip");
  await says(ANSWER, [t, true], "HG_NOT_FOUND", "a stranger let themselves in");
  await says(`select horsegpt.trip_update_add($1, 'left')`, [t], "HG_NOT_YOURS", "a stranger checked in");
  await says(`insert into horsegpt.trip_stops (trip_id, name, reason) values ($1, 'Mine', 'rest')`, [t], "row-level security", "a stranger added a stop");
});

await check("a driver marks the owner's own horse loaded, only one picked for that trip, and it keeps one line", async () => {
  const [me, driver, rider, stranger] = [await member(), await member(), await member(), await member()];
  const [h, home] = [await horse(me), await horse(me)]; const t = await trip(me, [h]);
  const MARK = `select horsegpt.trip_own_horse_mark($1, $2, $3)`;
  await as(me); for (const [who, role] of [[driver, "driver"], [rider, "horse_owner"]]) await db.query(ADD, [t, who, null, role]);
  await as(driver); await says(MARK, [t, h, "loaded"], "HG_NOT_YOURS", "marked before saying yes");
  await db.query(ANSWER, [t, true]);
  assert((await one(SHARED, [t])).t.other_horses[0].id === h, "the driver isn't told which horse it is");
  for (const s of ["loaded", "loaded", "delivered"]) await db.query(MARK, [t, h, s]);
  const s = (await one(SHARED, [t])).t;
  assert(s.horses.length === 1 && s.horses[0].status === "delivered" && s.other_horses.length === 0, "the horse isn't marked once");
  await says(MARK, [t, home, "loaded"], "HG_NOT_FOUND", "marked a horse that isn't on the trip");
  await says(MARK, [t, h, "gone"], "trip_horses_status_check", "saved a made-up word");
  await as(rider); await db.query(ANSWER, [t, true]); await says(MARK, [t, h, "loaded"], "HG_NOT_YOURS", "a horse owner marked somebody else's horse");
  await as(stranger); await says(MARK, [t, h, "loaded"], "HG_NOT_YOURS", "a stranger marked a horse");
});

await check("a horse owner sees their own horse and the route, not booking numbers, notes or other horses", async () => {
  const [me, rider] = [await member(), await member()]; const t = await trip(me);
  await as(me);
  await db.query(`insert into horsegpt.trip_stops (trip_id, name, reason, confirmation, phone) values ($1, 'Sample layover', 'overnight', 'AB12', '555-010-0000'), ($1, 'Someone''s house', 'pickup', null, null)`, [t]);
  await db.query(`insert into horsegpt.trip_horses (trip_id, horse_name) values ($1, 'Not theirs')`, [t]);
  await db.query(ADD, [t, rider, null, "horse_owner"]);
  await as(rider); await db.query(ANSWER, [t, true]);
  const s = (await one(SHARED, [t])).t;
  assert(s.notes == null && s.horses.length === 0 && s.stops.length === 1 && s.stops[0].confirmation == null && s.stops[0].phone == null, "a horse owner saw too much");
  assert(await count(`select 1 from horsegpt.trip_horses`) === 0 && await count(`select 1 from horsegpt.trip_stops where confirmation is not null`) === 0, "the tables show more than the screen");
  await says(`select horsegpt.trip_update_add($1, 'left')`, [t], "HG_NOT_YOURS", "a horse owner checked in for the driver");
});

await check("sharing ends on its day, when either blocks the other, when they are taken off, and when Admin switches it off", async () => {
  const [me, helper] = [await member(), await member()]; const t = await trip(me);
  const seen = async () => { await as(helper); return Boolean((await one(SHARED, [t]))?.t); };
  const back = async () => { await asOwner(); await db.query(`delete from horsegpt.blocks`); await db.query(`update horsegpt.trip_people set share_until = null`); };
  await as(me); const id = (await one(ADD, [t, helper, null, "helper"])).id; await as(helper); await db.query(ANSWER, [t, true]); assert(await seen(), "never shared");
  await asOwner(); await db.query(`update horsegpt.trip_people set share_until = current_date - 1`); assert(!(await seen()), "still open after its last day"); await back();
  await asOwner(); await db.query(`insert into horsegpt.blocks (blocker, blocked) values ($1, $2)`, [me, helper]); assert(!(await seen()), "a blocked member still sees it"); await back();
  await db.query("savepoint a"); await off("trip_sharing"); assert(!(await seen()), "still shared while switched off"); await asOwner(); await db.query("rollback to savepoint a");
  await as(me); await db.query(`select horsegpt.trip_person_drop($1)`, [id]); assert(!(await seen()), "still shared after being taken off");
});

await check("asking someone along twice tells them once, and Admin's limit holds", async () => {
  const [me, a, b] = [await member(), await member(), await member()]; const t = await trip(me);
  await as(me); await db.query(ADD, [t, a, null, "helper"]); await db.query(ADD, [t, a, null, "driver"]);
  await asOwner(); assert(await count(`select 1 from horsegpt.notifications where user_id = $1 and kind = 'trip_invite'`, [a]) === 1, "told more than once");
  await setting("trip_people_per_day", "1"); await as(me); await says(ADD, [t, b, null, "helper"], "HG_RATE_LIMIT", "past the limit");
});

await check("a haul goes ask, price, yes, trip, done and review, and only the two people see it", async () => {
  const [hauler, rider, other] = [await member(), await member(), await member()]; const p = await post(hauler); const h = await horse(rider); const theirs = await horse(other);
  await as(hauler); await says(SEND, [p, "[]", null], "HG_OWN_ITEM", "asked for a place on their own haul");
  await as(rider); await says(SEND, [p, JSON.stringify([{ animal_id: theirs, name: "Not mine" }]), null], "HG_NOT_YOURS", "sent somebody else's horse");
  const r = (await one(SEND, [p, JSON.stringify([{ animal_id: h, name: "Dusty", feed: "Two flakes" }]), null])).id;
  await says(DO, [r, "accept"], "HG_WRONG_STEP", "agreed before a price");
  await says(`select horsegpt.haul_request_quote($1, 100)`, [r], "HG_NOT_YOURS", "priced their own ride");
  await as(other); assert(await count(`select 1 from horsegpt.haul_requests`) === 0 && await count(`select 1 from horsegpt.haul_request_horses`) === 0, "a stranger read it");
  await says(DO, [r, "accept"], "HG_NOT_YOURS", "a stranger answered");
  await as(hauler); await db.query(`select horsegpt.haul_request_quote($1, 15000)`, [r]); await says(DO, [r, "accept"], "HG_WRONG_STEP", "the hauler agreed for the rider");
  await as(rider); assert((await one(DO, [r, "accept"])).s === "accepted", "no yes");
  await asOwner(); assert((await one(`select status from horsegpt.haul_posts where id = $1`, [p])).status === "closed", "a full haul is still open");
  const t = await trip(hauler); const theirTrip = await trip(rider);
  await says(`select horsegpt.haul_request_to_trip($1, $2)`, [r, t], "HG_NOT_YOURS", "the rider put it on a trip");
  await as(hauler); await says(`select horsegpt.haul_request_to_trip($1, $2)`, [r, theirTrip], "HG_NOT_YOURS", "it went on somebody else's trip");
  await db.query(`select horsegpt.haul_request_to_trip($1, $2)`, [r, t]);
  await as(rider); const s = (await one(SHARED, [t])).t; assert(s.horses.length === 1 && s.horses[0].name === "Dusty" && s.notes == null, "the rider can't follow their horse");
  await says(`select horsegpt.haul_review_save($1, 5, 'Great')`, [r], "HG_WRONG_STEP", "reviewed before it was done");
  await db.query(DO, [r, "done"]); await as(hauler); assert((await one(DO, [r, "done"])).s === "done", "not done when both said so");
  await as(rider); await db.query(`select horsegpt.haul_review_save($1, 5, 'On time')`, [r]);
  await as(other); const st = await one(`select * from horsegpt.haul_review_stats($1)`, [[hauler]]); assert(Number(st.stars) === 5 && st.hauls === 1, "the review isn't on the hauler");
  await says(`select horsegpt.haul_review_save($1, 1, 'Bad')`, [r], "HG_NOT_YOURS", "a stranger reviewed it");
});

await check("calling a haul off takes the horse and its owner off the trip and opens the post again; spaces can't be oversold", async () => {
  const [hauler, rider, second] = [await member(), await member(), await member()]; const p = await post(hauler, 1);
  await as(rider); const r = (await one(SEND, [p, JSON.stringify([{ name: "Dusty" }]), null])).id;
  await as(second); const r2 = (await one(SEND, [p, JSON.stringify([{ name: "Echo" }]), null])).id;
  await as(hauler); for (const x of [r, r2]) await db.query(`select horsegpt.haul_request_quote($1, 100)`, [x]);
  await as(rider); await db.query(DO, [r, "accept"]); await as(second); await says(DO, [r2, "accept"], "HG_FULL", "sold one space twice");
  const t = await trip(hauler); await as(hauler); await db.query(`select horsegpt.haul_request_to_trip($1, $2)`, [r, t]);
  await db.query(DO, [r, "cancel"]);
  await asOwner(); assert(await count(`select 1 from horsegpt.trip_horses where trip_id = $1`, [t]) === 0, "the horse is still on the trip");
  assert((await one(`select status from horsegpt.haul_posts where id = $1`, [p])).status === "open", "the space didn't open again");
  await as(rider); assert(!(await one(SHARED, [t]))?.t, "the rider still follows the trip");
});

await check("a stop's reviews, saves and corrections: one review each, saves are private, only staff take a correction", async () => {
  const [me, other, staff] = [await member(), await member(), await admin()];
  await asOwner(); const s = (await one(`insert into horsegpt.travel_stops (name, state, status, created_by) values ('Sample stop', 'TX', 'listed', $1) returning id`, [me])).id;
  const REVIEW = `select horsegpt.stop_review_save($1, $2, 'Clean stalls')`;
  await as(me); await db.query(REVIEW, [s, 2]); await db.query(REVIEW, [s, 4]); await db.query(`insert into horsegpt.stop_saves (stop_id) values ($1)`, [s]);
  assert((await one(`select * from horsegpt.stop_review_stats($1)`, [[s]])).reviews === 1, "one member counted twice");
  await says(`insert into horsegpt.stop_reviews (stop_id, user_id, stars) values ($1, $2, 5)`, [s, me], "permission denied", "wrote a review around the rules");
  await as(other); assert(await count(`select 1 from horsegpt.stop_saves`) === 0, "read another member's saves");
  const id = (await one(`select id from horsegpt.stop_reviews_list($1)`, [s])).id; await db.query(`select horsegpt.stop_review_drop($1)`, [id]);
  assert(await count(`select 1 from horsegpt.stop_reviews_list($1)`, [s]) === 1, "dropped somebody else's review");
  await says(`select horsegpt.stop_fix_send($1, 'website', 'javascript:alert(1)')`, [s], "HG_BAD_VALUE", "a bad link went in");
  await db.query(`select horsegpt.stop_fix_send($1, 'city', 'Weatherford')`, [s]); const f = (await one(`select id from horsegpt.stop_fixes`)).id;
  await says(`select horsegpt.stop_fix_decide($1, true)`, [f], "HG_ADMIN_ONLY", "a member took a correction");
  await as(staff); await db.query(`select horsegpt.stop_fix_decide($1, true)`, [f]); await asOwner(); assert((await one(`select city from horsegpt.travel_stops where id = $1`, [s])).city === "Weatherford", "the correction didn't go on");
});

await check("trucks and trailers, the roadside card, packing lists, weather places and the ground log are private, and their limits hold", async () => {
  const [me, other] = [await member(), await member()];
  await as(me); const rig = (await one(`insert into horsegpt.equipment (created_by, kind, name) values ($1, 'trailer', 'Sample trailer') returning id`, [me])).id;
  await db.query(`insert into horsegpt.rig_facts (equipment_id, empty_lb, max_lb) values ($1, 4000, 12000)`, [rig]);
  await db.query(`insert into horsegpt.rig_checks (equipment_id, kind, due_on) values ($1, 'tires', current_date + 5)`, [rig]);
  await db.query(`insert into horsegpt.roadside_cards (plan_name) values ('Sample plan')`);
  await db.query(`insert into horsegpt.packing_lists (name, items) values ('Show', array['Hay'])`);
  await db.query(`insert into horsegpt.weather_places (label, lat, lng) values ('Sample arena', 32.7, -97.8)`);
  await db.query(`insert into horsegpt.ranchsky_notes (owner_id, note, kind, noted_on, rain_in) values ($1, 'Soft', 'rain', current_date, 0.75)`, [me]);
  await as(other);
  for (const t of ["rig_facts", "rig_checks", "roadside_cards", "packing_lists", "weather_places", "ranchsky_notes"]) assert(await count(`select 1 from horsegpt.${t}`) === 0, `another member reads ${t}`);
  await says(`insert into horsegpt.rig_checks (equipment_id, kind, due_on) values ($1, 'tires', current_date)`, [rig], "row-level security", "wrote on somebody else's trailer");
  await setting("weather_places_max", "1"); await setting("packing_lists_max", "1"); await as(me);
  await says(`insert into horsegpt.weather_places (label, lat, lng) values ('Second', 32, -97)`, [], "HG_LIMIT", "past the places limit");
  await says(`insert into horsegpt.packing_lists (name, items) values ('Second', array['Hay'])`, [], "HG_LIMIT", "past the lists limit");
  await says(`insert into horsegpt.ranchsky_notes (owner_id, note, rain_in) values ($1, 'Flood', 61)`, [me], "rain_in", "61 inches of rain went in");
});

await check("state rules: every member reads them with their source, only staff change them", async () => {
  const [me, staff] = [await member(), await admin()];
  await as(me); assert(await count(`select 1 from horsegpt.horse_entry_rules where source_url like 'https://%'`) === 33, "the 33 checked states aren't there");
  assert(await refusal(`update horsegpt.horse_entry_rules set coggins_days = 1`), "a member changed a rule");
  await as(staff); assert(await count(`select 1 from horsegpt.horse_entry_rules`) === 33, "staff can't read them");
});

await check("outbreak orders: members read them, only staff add, change or switch one off, and a bad state code is refused", async () => {
  const [me, staff] = [await member(), await admin()];
  const SAVE = `select horsegpt.horse_outbreak_order_save($1, $2::jsonb)`;
  const order = (o = {}) => JSON.stringify({ state: "UT", disease: "Sample fever", from_states: ["TX", "NM", "TX"], certificate_days: 5, words: "Call first", source_name: "Sample page", source_url: "https://example.gov/x", active: true, ...o });
  await as(me); assert(await count(`select 1 from horsegpt.horse_outbreak_orders where source_url like 'https://%'`) === 26, "the 26 orders aren't there");
  await says(SAVE, [null, order()], "HG_ADMIN_ONLY", "a member added an order");
  assert(await refusal(`update horsegpt.horse_outbreak_orders set active = false`), "a member changed an order");
  await as(staff); await db.query(SAVE, [null, order()]);
  const made = await one(`select id, from_states, checked_on = current_date as today, active from horsegpt.horse_outbreak_orders where state = 'UT'`);
  assert(made.from_states.join() === "NM,TX" && made.today && made.active, "the order isn't what staff saved");
  await db.query(SAVE, [made.id, order({ active: false, certificate_days: null })]);
  const after = await one(`select active, certificate_days from horsegpt.horse_outbreak_orders where id = $1`, [made.id]);
  assert(after.active === false && after.certificate_days === null, "switching it off didn't save");
  await says(SAVE, [null, order({ from_states: ["Texas"] })], "HG_BAD_VALUE", "a state's name went in as a code");
  await says(SAVE, [null, order({ from_states: [] })], "HG_BAD_VALUE", "an order from nowhere went in");
  await says(SAVE, [randomUUID(), order()], "HG_NOT_FOUND", "an order that isn't there was changed");
});

await finish();
