// The riding app: rides, routes, trail reports and challenges members share, and what is kept back.
// Usage: DATABASE_URL=postgres://... node supabase/test/rls_riding_app_sharing.mjs
import { check, db, finish, mustFail, asOwner } from "./harness/rls-harness.mjs";
import { assert, member } from "./harness/profiles_social-helpers.mjs";
import { LINE, addRow, cnt, horse, me, one, people, ride, rows, setting } from "./harness/riding-helpers.mjs";

const DENIED = /row-level security|permission denied/;
const card = (id) => one("select * from horsegpt.ride_open_card($1)", [id]);
const route = (visibility) => addRow("ride_routes", { name: "Creek loop", line: LINE, distance_m: 5000, start_lat: 40, start_lng: -100, visibility });

await check("a shared ride's card: open to members, closed to blocked ones and to signed-out visitors, never with notes or the hidden zone", async () => {
  const { rider, stranger, blocked } = await people();
  const [open, team, mine] = [await ride(rider, "public"), await ride(rider, "team"), await ride(rider, "private")];
  await me(rider);
  await addRow("ride_prefs", { zone_lat: 40, zone_lng: -100, zone_m: 200 });
  assert((await card(open)).route.coordinates.length === 3, "the rider sees their whole line");
  await me(stranger);
  const seen = await card(open);
  assert(seen && !("notes" in seen), "a public ride should open, without notes");
  assert(seen.route.coordinates.length === 1, "points inside the hidden zone were shown");
  for (const id of [team, mine]) assert(!(await card(id)), "a ride kept back opened");
  await me(blocked);
  assert(!(await card(open)), "a blocked member opened the ride");
  assert((await rows("select * from horsegpt.ride_feed(false, 50)")).length === 0, "a blocked member sees it in the feed");
  await asOwner(); await db.query("set local role anon");
  await mustFail("select * from horsegpt.ride_open_card($1)", [open], DENIED);
});

await check("a rider under 18: strangers see the ride but never where; the linked parent sees both; routes and trail reports stay in the family", async () => {
  const { teen, parent, stranger } = await people();
  const log = await ride(teen, "public");
  await me(teen);
  const r = await route("public");
  await addRow("trail_reports", { place: "Creek", lat: 40, lng: -100, words: ["mud"] });
  await ride(teen, "public", { route_id: r });
  await me(stranger);
  assert((await card(log)).route === null, "a stranger sees where a young rider rode");
  assert(await cnt("ride_routes") === 0 && await cnt("trail_reports") === 0, "a young rider's route or report leaked");
  assert((await rows("select * from horsegpt.ride_route_board($1)", [r])).length === 0, "a young rider's route board leaked");
  await me(parent);
  assert((await rows("select * from horsegpt.ride_route_board($1)", [r])).length === 1, "the parent can't see the board");
  assert((await card(log)).route.coordinates.length === 3, "the parent can't see the line");
  assert(await cnt("ride_routes") === 1 && await cnt("trail_reports") === 1, "the parent can't see the route and report");
});

await check("well done and comments: only on rides I can open; the rider can clear comments; nobody signs as someone else", async () => {
  const { rider, stranger, blocked } = await people();
  const [open, mine] = [await ride(rider, "members"), await ride(rider, "private")];
  await me(stranger);
  await addRow("ride_kudos", { log_id: open });
  const said = await addRow("ride_comments", { log_id: open, body: "Nice loop" });
  await mustFail("insert into horsegpt.ride_kudos (log_id) values ($1)", [mine], DENIED);
  await mustFail("insert into horsegpt.ride_comments (log_id, body) values ($1, 'hi')", [mine], DENIED);
  await mustFail("insert into horsegpt.ride_comments (log_id, body, user_id) values ($1, 'hi', $2)", [open, rider], DENIED);
  await me(blocked);
  assert(await cnt("ride_comments") === 0 && await cnt("ride_kudos") === 0, "a blocked member reads the talk");
  await mustFail("insert into horsegpt.ride_comments (log_id, body) values ($1, 'hi')", [open], DENIED);
  assert((await db.query("delete from horsegpt.ride_comments")).rowCount === 0, "a blocked member deleted a comment");
  await me(rider);
  assert((await db.query("delete from horsegpt.ride_comments where id = $1", [said])).rowCount === 1, "the rider can't clear a comment on their ride");
});

await check("routes and trail reports: shared ones show, mine to change, blocked members out; the board counts only open rides", async () => {
  const { rider, stranger, blocked } = await people();
  await me(rider);
  const [open, kept] = [await route("members"), await route("private")];
  await addRow("trail_reports", { place: "Creek", lat: 40, lng: -100, words: ["mud"], route_id: open });
  await ride(rider, "members", { route_id: open });
  await ride(rider, "private", { route_id: open });
  await me(stranger);
  assert(await cnt("ride_routes") === 1 && await cnt("ride_routes", "id = $1", [kept]) === 0, "a private route leaked");
  assert(await cnt("trail_reports") === 1, "a trail report should show to members");
  assert((await db.query("update horsegpt.ride_routes set name = 'x'")).rowCount === 0, "a stranger renamed a route");
  assert((await db.query("delete from horsegpt.trail_reports")).rowCount === 0, "a stranger removed a report");
  assert((await one("select * from horsegpt.ride_route_board($1)", [open])).rides === 1, "a private ride counted on the board");
  await me(blocked);
  assert(await cnt("ride_routes") === 0 && await cnt("trail_reports") === 0, "a blocked member sees them");
});

await check("challenges: join through the door only, up to Admin's number, until it ends; people outside don't see who is in", async () => {
  const { rider, stranger, blocked, parent } = await people();
  const make = (visibility, ends = "current_date + 7") => one(`insert into horsegpt.ride_challenges (title, measure, starts_on, ends_on, visibility) values ('June miles', 'miles', current_date - 7, ${ends}, $1) returning id`, [visibility]).then((r) => r.id);
  await me(rider);
  const [open, kept, over] = [await make("public"), await make("private"), await make("public", "current_date - 1")];
  const join = (id) => db.query("select horsegpt.ride_challenge_join($1)", [id]);
  await join(open); await join(kept);
  await ride(rider, "team");
  await me(stranger);
  assert(await cnt("ride_challenges") === 2, "a private challenge leaked");
  assert(await cnt("ride_challenge_people") === 0, "who joined shows to someone outside");
  await mustFail("insert into horsegpt.ride_challenge_people (challenge_id) values ($1)", [open], DENIED);
  await mustFail("select horsegpt.ride_challenge_join($1)", [kept], /HG_NOT_FOUND/);
  await mustFail("select horsegpt.ride_challenge_join($1)", [over], /HG_OVER/);
  await join(open);
  const board = await rows("select * from horsegpt.ride_challenge_board($1)", [open]);
  assert(board.length === 2 && board[0].place === 1 && Number(board[0].have) === 3.1, "the board adds up the miles");
  await setting("ride_challenge_people_max", 2);
  await me(parent);
  await mustFail("select horsegpt.ride_challenge_join($1)", [open], /HG_FULL/);
  await me(blocked);
  await mustFail("select horsegpt.ride_challenge_join($1)", [open], /HG_NOT_FOUND/);
  assert((await rows("select * from horsegpt.ride_challenge_board($1)", [open])).length === 0, "a blocked member reads the board");
});

await check("a horse its owner keeps private is never named by someone else's open ride; its people and the rider still see it", async () => {
  const { rider, stranger } = await people();
  await asOwner();
  const staff = await member();
  const h = await horse(rider);
  await asOwner();
  await db.query("insert into horsegpt.horse_shares (animal_id, user_id, role) values ($1, $2, 'trainer')", [h, staff]);
  const id = await ride(staff, "public", { animal_id: h });
  const inFeed = async () => (await rows("select * from horsegpt.ride_feed(false, 50)")).find((r) => r.id === id).horse_name;
  for (const who of [staff, rider]) {
    await me(who);
    assert((await card(id)).horse_name && (await card(id)).animal_id === h && await inFeed(), "the horse's people can't see its name");
  }
  await me(stranger);
  const seen = await card(id);
  assert(seen && seen.horse_name === null && seen.animal_id === null && (await inFeed()) === null, "a private horse was named to a stranger");
  await asOwner();
  await db.query("update horsegpt.animals set visibility = 'members' where id = $1", [h]);
  await me(stranger);
  assert((await card(id)).horse_name && await inFeed(), "a horse open to members lost its name");
});

await check("a rider under 18: strangers never read what they worked on; the parent and the horse's people do", async () => {
  const { teen, parent, stranger, rider } = await people();
  const h = await horse(teen);
  await asOwner();
  await db.query("insert into horsegpt.horse_shares (animal_id, user_id, role) values ($1, $2, 'trainer')", [h, rider]);
  const id = await ride(teen, "public", { animal_id: h, what: "Lesson at Sample Barn" });
  await me(stranger);
  assert((await card(id)).what === null, "a stranger read a young rider's words");
  for (const who of [teen, parent, rider]) { await me(who); assert((await card(id)).what === "Lesson at Sample Barn", "the words are missing for someone who may read them"); }
  const grown = await ride(rider, "public", { what: "Pattern 4" });
  await me(stranger);
  assert((await card(grown)).what === "Pattern 4", "a grown rider's words went missing");
});

await check("a challenge board never counts Only me rides", async () => {
  const { rider, stranger } = await people();
  await me(rider);
  const ch = await addRow("ride_challenges", { title: "June miles", measure: "miles", starts_on: "2026-01-01", ends_on: "2026-12-31" });
  await asOwner();
  await db.query("update horsegpt.ride_challenges set starts_on = current_date - 7, ends_on = current_date + 7 where id = $1", [ch]);
  await me(rider);
  await db.query("select horsegpt.ride_challenge_join($1)", [ch]);
  await ride(rider, "private", { distance_m: 16093.44 });
  await ride(rider, "team", { distance_m: 1609.344 });
  for (const who of [stranger, rider]) {
    await me(who);
    const [row] = await rows("select * from horsegpt.ride_challenge_board($1)", [ch]);
    assert(Number(row.have) === 1 && row.rides === 1, "an Only me ride was counted");
  }
});

await finish();
