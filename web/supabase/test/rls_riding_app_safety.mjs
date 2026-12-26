// The riding app: safety check-ins with Admin's limits, parents always told for riders under 18, and live location links.
// Usage: DATABASE_URL=postgres://... node supabase/test/rls_riding_app_safety.mjs
import { check, db, finish, mustFail, asOwner } from "./harness/rls-harness.mjs";
import { assert, member } from "./harness/profiles_social-helpers.mjs";
import { cnt, flag, horse, me, one, people, rows, setting } from "./harness/riding-helpers.mjs";

const DENIED = /row-level security|permission denied/;
const start = (watchers, hours = 2) => one("select horsegpt.safety_start(now() + make_interval(hours => $2), $1::uuid[]) id", [watchers, hours]).then((r) => r.id);
const watching = async (who) => { await me(who); return rows("select * from horsegpt.safety_watching()"); };
const anon = async () => { await asOwner(); await db.query("select set_config('request.jwt.claims', '', true)"); await db.query("set local role anon"); };
const read = (token) => rows("select * from horsegpt.live_link_read($1)", [token]);
const link = async (who, animal = null) => { await me(who); return (await one("select * from horsegpt.live_link_start($1)", [animal])).token; };

await check("check-ins follow Admin's hours and people, and need at least one person", async () => {
  const { rider, stranger, parent } = await people();
  await setting("ride_checkin_max_hours", 5);
  await setting("ride_checkin_max_people", 1);
  await me(rider);
  await mustFail("select horsegpt.safety_start(now() + interval '6 hours', $1::uuid[])", [[stranger]], /HG_TIME: 5/);
  await mustFail("select horsegpt.safety_start(now() + interval '1 hour', $1::uuid[])", [[stranger, parent]], /HG_WATCHERS: 1/);
  await mustFail("select horsegpt.safety_start(now() + interval '1 hour', '{}'::uuid[])", [], /HG_WATCHERS: 1/);
  await start([stranger]);
  assert((await watching(stranger)).length === 1, "the person picked isn't watching");
  assert((await watching(parent)).length === 0, "someone not picked is watching");
});

await check("a rider under 18: the linked parent is told on every check-in, picked or not, and not once the link ends", async () => {
  const { teen, parent, stranger } = await people();
  await me(teen);
  await start([]);
  assert((await watching(parent)).length === 1, "the parent wasn't added");
  await me(teen);
  await start([stranger]);
  assert((await watching(parent)).length === 2, "the parent was left out when someone else was picked");
  await asOwner();
  await db.query("update horsegpt_lockbox.guardian_links set ended_at = now()");
  await me(teen);
  await mustFail("select horsegpt.safety_start(now() + interval '1 hour', '{}'::uuid[])", [], /HG_WATCHERS/);
});

await check("running late: only the rider moves the time, within Admin's hours, and not once it is finished", async () => {
  const { rider, stranger } = await people();
  await me(rider);
  const id = await start([stranger], 1);
  await db.query("select horsegpt.safety_extend($1, now() + interval '3 hours')", [id]);
  await mustFail("select horsegpt.safety_extend($1, now() + interval '400 hours')", [id], /HG_TIME/);
  assert(new Date((await watching(stranger))[0].expected_back_at) > new Date(Date.now() + 9e6), "the new time didn't reach the person watching");
  await mustFail("select horsegpt.safety_extend($1, now() + interval '3 hours')", [id], /HG_NOT_FOUND/);
  await me(rider);
  await db.query("select horsegpt.safety_done($1)", [id]);
  await mustFail("select horsegpt.safety_extend($1, now() + interval '3 hours')", [id], /HG_NOT_FOUND/);
});

await check("a live link opens with no sign-in, shows only a short name, the horse and the place, and stops when stopped", async () => {
  const { rider, stranger, blocked } = await people();
  const token = await link(rider, await horse(rider));
  assert((await one("select horsegpt.live_link_ping(40.5, -100.5, 250) ok")).ok === true, "ping refused");
  await anon();
  const [seen] = await read(token);
  assert(seen.rider_name === "Test R." && seen.horse_name && seen.lat === 40.5 && seen.battery === 100, "the page's facts are wrong");
  assert((await read("0".repeat(64))).length === 0, "a made-up link opened");
  await mustFail("select * from horsegpt.ride_live_links", [], DENIED);
  await mustFail("select horsegpt.live_link_ping(1, 1)", [], DENIED);
  await me(blocked);
  assert((await read(token)).length === 0, "a blocked member, signed in, opened it");
  await me(stranger);
  assert(await cnt("ride_live_links") === 0, "someone else's links are listed");
  assert((await one("select horsegpt.live_link_ping(1, 1) ok")).ok === false, "a stranger's ping counted");
  await db.query("select horsegpt.live_link_stop()");
  await anon();
  assert((await read(token)).length === 1, "a stranger stopped the link");
  await me(rider);
  await mustFail("insert into horsegpt.ride_live_links (token, expires_at) values (repeat('a', 64), now())", [], DENIED);
  await db.query("select horsegpt.live_link_stop()");
  await asOwner();
  assert((await one("select lat, lng from horsegpt.ride_live_links where token = $1", [token])).lat === null, "the last place was kept after stopping");
  await anon();
  assert((await read(token)).length === 0, "a stopped link still opens");
});

await check("a live link ends on time, a new one replaces the old, and Admin's switch closes them all", async () => {
  const { rider } = await people();
  const first = await link(rider), second = await link(rider);
  await anon();
  assert((await read(first)).length === 0 && (await read(second)).length === 1, "the old link should stop when a new one starts");
  await flag("ride_live_link", false);
  await anon();
  assert((await read(second)).length === 0, "the switch is off but the link opens");
  await me(rider);
  await mustFail("select * from horsegpt.live_link_start(null)", [], /HG_OFF/);
  await flag("ride_live_link", true);
  await asOwner();
  await db.query("update horsegpt.ride_live_links set expires_at = now() - interval '1 minute'");
  await anon();
  assert((await read(second)).length === 0, "a link past its time opens");
  await me(rider);
  assert((await one("select horsegpt.live_link_ping(40, -100) ok")).ok === false, "a link past its time takes a place");
});

await check("a young rider's live link never opens for whoever holds it: only the linked parent, signed in", async () => {
  const { teen, parent, stranger } = await people();
  const token = await link(teen);
  await anon();
  assert((await read(token)).length === 0, "it opened with no sign-in");
  await me(stranger);
  assert((await read(token)).length === 0, "a stranger opened it");
  await me(parent);
  assert((await read(token)).length === 1, "the parent can't open it");
  await asOwner();
  await db.query("update horsegpt_lockbox.guardian_links set ended_at = now()");
  const other = await member();
  for (const who of [other, parent]) { await me(who); assert((await read(token)).length === 0, "it opened without a link to the rider"); }
});

await finish();
