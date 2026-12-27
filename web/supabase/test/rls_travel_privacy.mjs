// Travel: under 18s, blocks, linked parents, reported reviews, and names or addresses that must not leak.
import {
  ANSWER, CHECKIN, DO, SAFE, SHARED, UPDATES, admin, all, as, asOwner, assert, block, check, count, db, haulDone, haulOn, horse, join, member, one, says, teenOf, told, trip, finish,
} from "./harness/travel-helpers.mjs";

await check("an adult the teen doesn't know sees that a teen driver checked in, never where, the words or the name", async () => {
  const [me, stranger, parent] = [await member(), await member(), await member()]; const teen = await teenOf(parent, me); const t = await trip(me);
  await join(me, t, teen, "driver"); await join(me, t, stranger, "follower");
  await as(teen); await db.query(CHECKIN, [t]);
  await as(me); const mine = (await all(UPDATES, [t]))[0]; assert(mine.lat === 32.75 && mine.body === "At the red barn", "the trip's owner, who may talk to the teen, lost the check-in");
  await as(stranger); const u = (await all(UPDATES, [t]))[0];
  assert(u && u.lat === null && u.lng === null && u.body === null && u.by_name === SAFE, `an adult stranger reads ${JSON.stringify(u)}`);
  assert(await count(`select 1 from horsegpt.trip_updates`) === 0, "the table shows what the list hides");
  assert((await one(SHARED, [t])).t.people.some((p) => p.name === SAFE), "the people on the trip give the teen's name");
  const n = (await told(stranger)).filter((x) => x.title.includes("Sample haul"));
  assert(n.length > 0 && n.every((x) => !/Tina|red barn/.test(`${x.title}${x.body}`) && x.actor !== teen), `the alert says ${JSON.stringify(n)}`);
});

await check("a teen who stops following an adult closes the trip to them at once, and opens it by following again", async () => {
  const [coach, parent] = [await member(), await member()]; const teen = await teenOf(parent, coach); const t = await trip(teen);
  await join(teen, t, coach, "follower"); await as(teen); await db.query(CHECKIN, [t]);
  await as(coach); assert((await one(SHARED, [t])).t && (await all(UPDATES, [t]))[0].lat === 32.75, "never shared");
  await asOwner(); await db.query(`delete from horsegpt.follows where follower = $1`, [teen]); const before = (await told(coach)).length;
  await as(teen); await db.query(CHECKIN, [t]);
  await as(coach);
  assert(!(await one(SHARED, [t]))?.t && await count(UPDATES, [t]) === 0 && await count(`select 1 from horsegpt.trips_shared_with_me()`) === 0 && await count(`select 1 from horsegpt.trip_updates`) === 0, "the adult still reads the teen's trip");
  assert((await told(coach)).length === before, "the adult still gets the alert");
  await as(coach); await says(ANSWER, [t, true], "HG_NOT_FOUND", "the adult said yes after the rule said no");
  await asOwner(); await db.query(`insert into horsegpt.follows (follower, target_kind, target_id) values ($1, 'member', $2)`, [teen, coach]);
  await as(coach); assert((await one(SHARED, [t]))?.t, "following again didn't open it");
});

await check("a driver who blocks a follower takes their place, words, name and alerts away from that follower", async () => {
  const [me, driver, follower] = [await member(), await member(), await member()]; const t = await trip(me);
  await join(me, t, driver, "driver"); await join(me, t, follower, "follower"); await block(driver, follower);
  const before = (await told(follower)).length;
  await as(driver); await db.query(CHECKIN, [t]);
  await as(follower); const u = (await all(UPDATES, [t]))[0]; assert(u.lat === null && u.body === null && u.by_name === null, `the blocked follower reads ${JSON.stringify(u)}`);
  assert((await told(follower)).length === before, "the blocked follower got the alert");
  await as(me); assert((await all(UPDATES, [t]))[0].lat === 32.75, "the owner lost it too");
});

await check("reviews and the board never give an under 18's name to a member they don't know", async () => {
  const [me, parent, other] = [await member(), await member(), await member()]; const teen = await teenOf(parent, me);
  await asOwner(); const s = (await one(`insert into horsegpt.travel_stops (name, state, status, created_by) values ('Sample stop', 'TX', 'listed', $1) returning id`, [me])).id;
  await as(teen); await db.query(`select horsegpt.stop_review_save($1, 4, 'Clean stalls')`, [s]); const r = await haulDone(me, teen); await as(teen); await db.query(`select horsegpt.haul_review_save($1, 5, 'On time')`, [r]);
  await as(other);
  assert((await one(`select by_name from horsegpt.stop_reviews_list($1)`, [s])).by_name === SAFE, "the stop review names the teen");
  assert((await one(`select by_name from horsegpt.haul_reviews_of($1)`, [me])).by_name === SAFE, "the haul review names the teen");
});

await check("a linked parent sees the teen's trips, check-ins, haul words, places and reviews; nobody else does", async () => {
  const [me, parent, other] = [await member(), await member(), await member()]; const teen = await teenOf(parent, me); const t = await trip(teen);
  await join(teen, t, me, "follower"); await as(teen); await db.query(CHECKIN, [t]);
  await db.query(`insert into horsegpt.haul_posts (created_by, kind, from_state, to_state, leave_on, notes) values ($1, 'need_ride', 'TX', 'OK', current_date, 'One quiet pony')`, [teen]);
  const r = await haulDone(me, teen); await as(teen); await db.query(`select horsegpt.haul_review_save($1, 5, 'On time')`, [r]);
  const SEEN = `select kind, detail from horsegpt.guardian_teen_activity($1, 50)`;
  await as(parent); const seen = await all(SEEN, [teen]); const has = (k, re) => seen.some((x) => x.kind === k && re.test(x.detail));
  assert(has("trip_share", /Sample haul/) && has("trip_checkin", /red barn.*32\.75/) && has("haul_request", /Barn.*Arena.*Room for one\?/) && has("haul_post", /One quiet pony/) && has("haul_review", /On time/) && has("follows", /member/), `the parent sees ${JSON.stringify(seen)}`);
  await as(other); await says(SEEN, [teen], "HG_NOT_PARENT", "a stranger read a teen's activity");
});

await check("a linked parent reads somebody else's check-in no further than their teen does: another teen's, or a driver's who blocked theirs", async () => {
  const [me, driver, parentA, parentB] = [await member(), await member(), await member(), await member()]; const teenA = await teenOf(parentA, me); const teenB = await teenOf(parentB, me); const t = await trip(me);
  await join(me, t, teenA, "follower"); await join(me, t, teenB, "driver"); await join(me, t, driver, "driver");
  await asOwner(); await db.query(`insert into horsegpt.follows (follower, target_kind, target_id) values ($1, 'member', $2)`, [teenA, driver]);
  const GOT = `select detail from horsegpt.guardian_teen_activity($1, 50) where kind = 'trip_checkin_received'`; const OWN = `select detail from horsegpt.guardian_teen_activity($1, 50) where kind = 'trip_checkin'`;
  const got = async (parent, teen) => { await as(parent); return (await all(GOT, [teen])).map((x) => x.detail); }; const LEAK = /red barn|32\.75|Tina/;
  await as(teenB); await db.query(CHECKIN, [t]);
  await as(teenA); const u = (await all(UPDATES, [t]))[0]; assert(u && u.lat === null && u.body === null, "teen A reads teen B's place");
  let d = await got(parentA, teenA); assert(d.length === 1 && d[0].includes(SAFE) && !LEAK.test(d[0]), `teen A's parent reads ${JSON.stringify(d)}`);
  await as(parentB); d = (await all(OWN, [teenB])).map((x) => x.detail); assert(d.length === 1 && /red barn.*32\.75/.test(d[0]), "teen B's own parent lost the check-in");
  await asOwner(); await db.query(`delete from horsegpt.trip_updates where trip_id = $1`, [t]); await as(driver); await db.query(CHECKIN, [t]);
  d = await got(parentA, teenA); assert(d.length === 1 && /red barn.*32\.75/.test(d[0]), `the parent lost what the teen can read: ${JSON.stringify(d)}`);
  const name = d[0].split(",")[0]; await block(driver, teenA);
  d = await got(parentA, teenA); assert(d.length === 1 && !LEAK.test(d[0]) && !d[0].includes(name), `after the block the parent reads ${JSON.stringify(d)}`);
});

await check("a linked parent's page names another under 18 who joined by age group no more than one with a birth date", async () => {
  const [me, parentA, parentB] = [await member(), await member(), await member()]; const teenA = await teenOf(parentA, me); const teenB = await teenOf(parentB, me); const t = await trip(me);
  await asOwner(); await db.query("set local session_replication_role = replica"); await db.query(`update horsegpt.accounts set adult_on = null, is_18_plus = null where user_id = $1`, [teenB]); await db.query("set local session_replication_role = origin");
  await join(me, t, teenA, "follower"); await join(me, t, teenB, "driver"); await as(teenB); await db.query(CHECKIN, [t]);
  await as(parentA); const d = (await all(`select detail from horsegpt.guardian_teen_activity($1, 50) where kind = 'trip_checkin_received'`, [teenA]));
  assert(d.length === 1 && d[0].detail.includes(SAFE) && !/Tina/.test(d[0].detail), `the parent reads ${JSON.stringify(d)}`);
});

await check("a review can be reported once by each member, staff hide it or leave it up, and a hidden one can't be written again", async () => {
  const [hauler, rider, a, staff] = [await member(), await member(), await member(), await admin()]; const r = await haulDone(hauler, rider);
  const REPORT = `select horsegpt.review_report_send('haul', $1, $2, $3)`; const DECIDE = `select horsegpt.review_report_decide('haul', $1, $2)`; const LIST = `select id from horsegpt.haul_reviews_of($1)`;
  await as(rider); await db.query(`select horsegpt.haul_review_save($1, 1, 'Lives on Sample Lane')`, [r]); const id = (await one(LIST, [hauler])).id;
  await says(REPORT, [id, "minor", null], "HG_NOT_YOURS", "reported their own");
  await as(a); await db.query(REPORT, [id, "minor", "It says where"]); await db.query(REPORT, [id, "minor", null]);
  await says(`select * from horsegpt.review_reports_open()`, [], "HG_ADMIN_ONLY", "a member read the reports"); await says(DECIDE, [id, true], "HG_ADMIN_ONLY", "a member hid a review");
  await db.query(`select horsegpt.haul_review_drop($1)`, [id]); assert(await count(LIST, [hauler]) === 1, "a member dropped somebody else's review");
  await as(rider); assert(await count(`select 1 from horsegpt.review_reports`) === 0, "the writer can read who reported them");
  assert((await told(staff)).some((x) => x.title.includes("a minor may be at risk")), "staff weren't told");
  await as(staff); const open = await all(`select * from horsegpt.review_reports_open()`); assert(open.length === 1 && open[0].reports === 1 && open[0].urgent && open[0].notes[0] === "It says where", `staff see ${JSON.stringify(open)}`);
  await db.query(DECIDE, [id, false]); await as(a); assert(await count(LIST, [hauler]) === 1, "left up, but gone");
  await db.query(REPORT, [id, "other", null]); await as(staff); await db.query(DECIDE, [id, true]);
  await as(a); assert(await count(LIST, [hauler]) === 0 && Number((await one(`select reviews from horsegpt.haul_review_stats($1)`, [[hauler]])).reviews) === 0 && await count(`select 1 from horsegpt.haul_reviews`) === 0, "a hidden review still shows or counts");
  await as(rider); await db.query(`select horsegpt.haul_review_drop($1)`, [id]); await db.query(`select horsegpt.haul_review_save($1, 1, 'Again')`, [r]);
  await as(a); assert(await count(LIST, [hauler]) === 0, "writing it again brought it back");
  await asOwner(); assert(await count(`select 1 from horsegpt.audit_log where action in ('review.hide', 'review.left_up') and actor = $1`, [staff]) === 2, "the audit log missed it");
});

await check("nobody can review a rider under 18, and one written before shows to nobody else", async () => {
  const [hauler, parent, other] = [await member(), await member(), await member()]; const teen = await teenOf(parent, hauler); const r = await haulDone(hauler, teen);
  await as(hauler); await says(`select horsegpt.haul_review_save($1, 1, 'Lives by the school')`, [r], "HG_YOUNG", "an adult reviewed a teen");
  assert((await one(`select can_review from horsegpt.haul_requests_mine()`)).can_review === false, "the form is still offered");
  await asOwner(); await db.query(`insert into horsegpt.haul_reviews (request_id, by_user, about_user, stars, body) values ($1, $2, $3, 1, 'Lives by the school')`, [r, hauler, teen]);
  await as(other); assert(await count(`select 1 from horsegpt.haul_reviews_of($1)`, [teen]) === 0 && await count(`select 1 from horsegpt.haul_reviews`) === 0, "a stranger reads a review about a teen");
});

await check("only horses and rigs the member can see go on a trip, so an id never gives a name away", async () => {
  const [me, other] = [await member(), await member()]; const theirs = await horse(other); const mine = await horse(me);
  await as(other); const rig = (await one(`insert into horsegpt.equipment (created_by, kind, name) values ($1, 'trailer', 'Their trailer') returning id`, [other])).id;
  const NEW = `insert into horsegpt.trips (created_by, title, leave_on, animal_ids, trailer_id) values ($1, 'Sample', current_date, $2, $3) returning id`;
  await as(me); await says(NEW, [me, [theirs], null], "HG_NOT_YOURS", "put a private horse on a trip"); await says(NEW, [me, [], rig], "HG_NOT_YOURS", "put somebody else's trailer on a trip");
  const t = (await one(NEW, [me, [mine], null])).id;
  await says(`update horsegpt.trips set animal_ids = $2 where id = $1`, [t, [mine, theirs]], "HG_NOT_YOURS", "added a private horse later"); await says(`update horsegpt.trips set truck_id = $2 where id = $1`, [t, rig], "HG_NOT_YOURS", "added a truck later");
});

await check("the hauler reads the rider's addresses while the haul is on, not once it's over or either blocked the other", async () => {
  const [hauler, rider] = [await member(), await member()]; const { r, t } = await haulOn(hauler, rider);
  const seen = async () => { await as(hauler); return [(await one(`select pickup_place, message from horsegpt.haul_requests_mine()`)), (await one(`select pickup_place from horsegpt.trip_horses_list($1)`, [t]))]; };
  let [q, h] = await seen(); assert(q.pickup_place === "Barn" && q.message && h.pickup_place === "Barn", "the hauler can't find the horse");
  await says(`select pickup_place from horsegpt.haul_requests`, [], "permission denied", "read around the list"); await says(`select pickup_place from horsegpt.trip_horses`, [], "permission denied", "read around the list");
  await db.query("savepoint a"); await block(rider, hauler); [q, h] = await seen(); assert(q.pickup_place === null && q.message === null && h.pickup_place === null, "still there after a block"); await asOwner(); await db.query("rollback to savepoint a");
  for (const u of [hauler, rider]) { await as(u); await db.query(DO, [r, "done"]); }
  [q, h] = await seen(); assert(q.pickup_place === null && q.message === null && h.pickup_place === null, "still there after the haul");
  await as(rider); assert((await one(`select pickup_place from horsegpt.haul_requests_mine()`)).pickup_place === "Barn", "the rider lost their own words");
});

await check("an under 18 who joined by age group, with no birth date on file, is named to strangers no more than one with it", async () => {
  const [me, parent, other] = [await member(), await member(), await member()]; const teen = await teenOf(parent, me);
  await asOwner(); await db.query("set local session_replication_role = replica"); await db.query(`update horsegpt.accounts set adult_on = null, is_18_plus = null where user_id = $1`, [teen]); await db.query("set local session_replication_role = origin");
  const r = await haulDone(me, teen); await as(teen); await db.query(`select horsegpt.haul_review_save($1, 5, 'On time')`, [r]);
  const t = await trip(me); await join(me, t, teen, "driver"); await join(me, t, other, "follower"); await as(teen); await db.query(CHECKIN, [t]);
  await as(other); assert((await one(`select horsegpt.travel_name($1) as n`, [teen])).n === SAFE && (await one(`select by_name from horsegpt.haul_reviews_of($1)`, [me])).by_name === SAFE, "a stranger reads the teen's name");
  assert((await all(UPDATES, [t]))[0].by_name === SAFE && (await one(SHARED, [t])).t.people.some((p) => p.name === SAFE), "a trip gives the teen's name");
  await as(teen); assert(/Tina/.test((await one(`select horsegpt.travel_name($1) as n`, [teen])).n), "the teen lost their own name");
});

await check("a barn owner puts a boarder's private horse, and its feed notes, on a barn trip; an outsider can't", async () => {
  const [barnOwner, boarder, other] = [await member(), await member(), await member()]; const h = await horse(boarder);
  await asOwner(); const barn = (await one(`insert into horsegpt.profiles (owner_id, kind, slug, name) values ($1, 'farm', 'sample-travel-barn', 'Sample Barn') returning id`, [barnOwner])).id;
  await db.query(`insert into horsegpt.barn_horses (barn_id, animal_id, added_by) values ($1, $2, $3)`, [barn, h, barnOwner]);
  await as(barnOwner); const t = (await one(`insert into horsegpt.trips (barn_id, title, leave_on, animal_ids) values ($1, 'Sample show', current_date, $2) returning id`, [barn, [h]])).id;
  await db.query(`insert into horsegpt.trip_horses (trip_id, animal_id, horse_name, feed_notes) values ($1, $2, 'Dusty', 'One flake')`, [t, h]);
  await as(other); await says(`insert into horsegpt.trips (created_by, title, leave_on, animal_ids) values ($1, 'Sample', current_date, $2)`, [other, [h]], "HG_NOT_YOURS", "an outsider put the horse on a trip");
});

await finish();
