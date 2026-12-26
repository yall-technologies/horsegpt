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
  assert((await watching(parent)).filter((c) => c.status === "active").length === 1, "the parent was left out when someone else was picked");
  assert((await watching(stranger)).length === 1, "the one picked isn't watching");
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

await check("late, given more time, late again: the people watching are told each time", async () => {
  const { rider, stranger } = await people();
  await me(rider);
  const id = await start([stranger], 1);
  const late = async () => {
    await asOwner();
    await db.query("update horsegpt_lockbox.safety_checkins set expected_back_at = now() - interval '1 minute' where id = $1", [id]);
    await db.query("select horsegpt_lockbox.safety_tick()");
    return rows("select channel, status from horsegpt.care_notifications where kind = 'safety' and ref_id = $1", [id]);
  };
  const first = await late();
  assert(first.length === 2 && first.every((n) => n.status === "due"), "nobody was told the first time");
  await db.query("update horsegpt.care_notifications set status = 'sent', sent_at = now() where ref_id = $1", [id]);
  await db.query("select horsegpt_lockbox.safety_tick()");
  assert(await cnt("care_notifications", "ref_id = $1 and status = 'sent'", [id]) === 2, "the same lateness was told twice");
  await me(rider);
  await db.query("select horsegpt.safety_extend($1, now() + interval '1 hour')", [id]);
  const second = await late();
  assert(second.length === 2 && second.every((n) => n.status === "due"), "nobody was told the second time");
});

await check("an open check-in stays in the watcher's list past two days, with the place, also during a call for help; a finished one drops off", async () => {
  const { rider, stranger } = await people();
  await me(rider);
  const id = await start([stranger], 40);
  const list = async () => { await asOwner(); await db.query("update horsegpt_lockbox.safety_checkins set started_at = now() - interval '49 hours', ended_at = null where id = $1", [id]); return watching(stranger); };
  assert((await list()).length === 1, "a long check-in dropped off the list");
  await me(rider);
  await db.query("select horsegpt.safety_alert_now($1, 40, -100)", [id]);
  const [seen] = await list();
  assert(seen?.status === "alert" && seen.last_lat === 40, "the place is gone during a call for help");
  await me(rider);
  await db.query("select horsegpt.safety_done($1)", [id]);
  assert((await list()).length === 0, "a finished check-in stays listed for good");
});

await check("a new check-in closes one left open on another phone, but never a call for help", async () => {
  const { rider, stranger } = await people();
  await me(rider);
  await start([stranger]);
  const help = await start([stranger]);
  const open = async () => (await watching(stranger)).filter((c) => c.status !== "done").map((c) => c.status).sort().join();
  assert(await open() === "active", "the one left open still runs");
  await me(rider);
  await db.query("select horsegpt.safety_alert_now($1)", [help]);
  await start([stranger]);
  assert(await open() === "active,alert", "a call for help was closed");
});

await check("a parent who blocked the rider is left out and doesn't stop the check-in; nobody left to tell is refused", async () => {
  const { teen, parent, stranger } = await people();
  await me(parent);
  await db.query("insert into horsegpt.blocks (blocker, blocked) values ($1, $2)", [parent, teen]);
  await me(teen);
  await start([stranger]);
  assert((await watching(parent)).length === 0 && (await watching(stranger)).length === 1, "the wrong people are watching");
  await me(teen);
  await mustFail("select horsegpt.safety_start(now() + interval '1 hour', '{}'::uuid[])", [], /HG_WATCHERS/);
});

await check("a live link that ran out keeps no place; a linked parent sees when a young rider's link is on, nobody else does", async () => {
  const { rider, teen, parent, stranger } = await people();
  await link(rider);
  await db.query("select horsegpt.live_link_ping(40, -100)");
  await asOwner();
  await db.query("update horsegpt.ride_live_links set started_at = now() - interval '13 hours', expires_at = now() - interval '1 hour'");
  await db.query("select horsegpt_lockbox.safety_tick()");
  assert((await one("select lat from horsegpt.ride_live_links")).lat === null, "the last place was kept after the link ran out");
  const token = await link(teen);
  const seen = async (who) => { await me(who); return rows("select * from horsegpt.live_links_watching()"); };
  const [k] = await seen(parent);
  assert(k?.token === token && (await read(k.token)).length === 1, "the parent isn't shown the link");
  assert((await seen(stranger)).length === 0 && (await seen(teen)).length === 0 && (await seen(rider)).length === 0, "someone else was shown the link");
  await asOwner();
  await db.query("update horsegpt_lockbox.guardian_links set ended_at = now()");
  assert((await seen(parent)).length === 0, "a parent whose tie ended still sees it");
});

await check("a live link never names a horse someone else keeps private", async () => {
  const { rider, stranger } = await people();
  const h = await horse(stranger);
  await asOwner();
  await db.query("insert into horsegpt.horse_shares (animal_id, user_id, role) values ($1, $2, 'trainer')", [h, rider]);
  const token = await link(rider, h);
  await anon();
  assert((await read(token))[0].horse_name === null, "a private horse was named on a live link");
});

await finish();
