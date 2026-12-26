// Events from outside sources, the finder, made-up names and doubled listings (migration 20261225180100).
// Usage: DATABASE_URL=postgres://... node supabase/test/rls_events_outside.mjs
import { asOwner, check, db, finish, mustFail } from "./harness/rls-harness.mjs";
import { admin, member } from "./harness/screen_gaps-helpers.mjs";
import { find, flag, must, one, rows, setting, show, signIn, takeIn } from "./harness/events-helpers.mjs";

const day = async (n) => { await asOwner(); return (await one(`select (current_date + $1::int)::text d`, [n])).d; };
const row = async (ref, more = {}) => ({ ref, name: `Sample Hills Jackpot ${ref}`, kind: "jackpot", starts_on: await day(10), venue: "Sample Hills Arena", city: "Hilltown", state: "tx",
  url: "https://example.org/e", producer: "Sample Hills Barrels", disciplines: ["Barrel racing"], added_money_cents: 200000, facts: [["Stalls", "Yes"]], ...more });

await check("a source's events come in once, show with the source named, and a second read adds none", async () => {
  const list = [await row("1"), await row("2", { added_money_cents: 0, disciplines: ["Breakaway roping"] })];
  let r = await takeIn(list);
  must(r.seen === 2 && r.added === 2, JSON.stringify(r));
  r = await takeIn(list);
  must(r.seen === 2 && r.added === 0, JSON.stringify(r));
  await signIn(await member());
  const got = await find({ q: "sample hills" });
  must(got.length === 2 && got.every((x) => x.source_name === "WPRA" && x.state === "TX") && got[0].total === 2, JSON.stringify(got));
  must((await find({ q: "sample hills", added: 1000 })).length === 1, "added money filter");
  must((await find({ q: "sample hills", disciplines: ["Breakaway Roping"] })).length === 1, "discipline filter");
  must((await find({ q: "sample hills", states: ["OK"] })).length === 0, "state filter");
  must((await find({ producer: "Sample Hills Barrels" })).length === 2, "producer filter");
  must((await one(`select count(*)::int n from horsegpt.event_venues`)).n === 1, "one arena page for both");
});
await check("the switch for outside events and the source's own switch both hide them", async () => {
  await takeIn([await row("1")]);
  const a = await admin();
  await signIn(a);
  await db.query(`select horsegpt.admin_event_source_set('wpra', false)`);
  must((await find({ q: "sample hills" })).length === 0, "source off");
  await db.query(`select horsegpt.admin_event_source_set('wpra', true)`);
  must((await find({ q: "sample hills" })).length === 1, "source on");
  await flag("events_outside_on", false);
  await signIn(a);
  must((await find({ q: "sample hills" })).length === 0, "all off");
});
await check("only the server can take events in or claim a read, and a read is claimed once", async () => {
  await signIn(await member());
  await mustFail(`select * from horsegpt.events_take_in('wpra', '[]')`, [], /permission denied/);
  await mustFail(`select horsegpt.event_source_due('wpra')`, [], /permission denied/);
  await mustFail(`select * from horsegpt.event_sources, (select 1/count(*) from horsegpt.event_sources) x`, [], /division by zero/);
  await asOwner();
  must(!(await one(`select horsegpt.event_source_due('wpra') d`)).d, "the switch starts off");
  await flag("events_outside_pull", true);
  must((await one(`select horsegpt.event_source_due('wpra') d`)).d && !(await one(`select horsegpt.event_source_due('wpra') d`)).d, "claimed once");
});
await check("a member can't pretend an event came from a source, or mark it", async () => {
  const s = await show();
  await mustFail(`update horsegpt.events set source_key = 'wpra' where id = $1`, [s.event], /permission denied/);
  await mustFail(`update horsegpt.events set facts = '[["a","b"]]' where id = $1`, [s.event], /permission denied/);
  await mustFail(`insert into horsegpt.events (name, slug, starts_on, source_key) values ('Sample Two', 'sample-two', current_date, 'wpra')`, [], /permission denied/);
});
await check("a made-up name hides the event from members until the name is fixed; the owner still sees it", async () => {
  const s = await show({ name: "Creek Classic (not real)" });
  must((await rows(`select 1 from horsegpt.events where id = $1`, [s.event])).length === 1, "owner sees it");
  await signIn(await member());
  must((await rows(`select 1 from horsegpt.events where id = $1`, [s.event])).length === 0 && (await find({ q: "creek classic" })).length === 0, "hidden from others");
  await signIn(s.owner);
  await db.query(`update horsegpt.events set name = 'Creek Classic' where id = $1`, [s.event]);
  await signIn(await member());
  must((await find({ q: "creek classic" })).length === 1, "back once fixed");
});
await check("staff change the word list and every event is looked at again; a member can't", async () => {
  await show({ name: "Purple Moon Barrels" });
  await mustFail(`select horsegpt.event_names_recheck()`, [], /Staff only/);
  const a = await admin();
  await setting("event_blocked_words", "purple moon");
  await signIn(a);
  must((await one(`select horsegpt.event_names_recheck() n`)).n === 1, "one hidden");
  await signIn(await member());
  must((await find({ q: "purple moon" })).length === 0, "gone from the finder");
});
await check("an event somebody runs here keeps its own words when the source is read again", async () => {
  await takeIn([await row("9")]);
  const m = await member();
  const e = await one(`select id from horsegpt.events where source_ref = '9'`);
  await db.query(`insert into horsegpt.event_staff (event_id, user_id, role) values ($1, $2, 'secretary')`, [e.id, m]);
  await takeIn([await row("9", { name: "Sample Hills Renamed", facts: [["Stalls", "No"]] })]);
  await asOwner();
  const r = await one(`select name, facts from horsegpt.events where id = $1`, [e.id]);
  must(r.name === "Sample Hills Jackpot 9" && r.facts[0][1] === "No", JSON.stringify(r));
});
await check("two listings of one show are found, made one, and an old link moves; followers come along", async () => {
  const s = await show({ name: "Lone Oak Spring Classic 2027" });
  await takeIn([await row("5", { name: "Lone Oak Spring Classic", starts_on: await day(21) })]);
  await asOwner();
  const dup = await one(`select id, slug from horsegpt.events where source_ref = '5'`);
  const m = await member();
  await signIn(m);
  await db.query(`insert into horsegpt.event_saves (event_id) values ($1)`, [dup.id]);
  must((await rows(`select * from horsegpt.event_copies('Lone Oak Spring Classic', current_date + 20, 'TX')`)).length === 2, "both offered");
  await mustFail(`select * from horsegpt.admin_event_copies()`, [], /Staff only/);
  await mustFail(`select horsegpt.admin_event_same($1, $2, true)`, [s.event, dup.id], /Staff only/);
  const a = await admin();
  await signIn(a);
  must((await rows(`select * from horsegpt.admin_event_copies()`)).length === 1, "staff see the pair");
  await db.query(`select horsegpt.admin_event_same($1, $2, true)`, [s.event, dup.id]);
  await signIn(m);
  must((await find({ who: "saved" }))[0]?.id === s.event, "the save moved");
  must((await one(`select horsegpt.event_moved_to($1) s`, [dup.slug])).s === s.slug, "the old link moves");
});
await check("distance is real miles, and the nearest comes first", async () => {
  await takeIn([await row("1", { city: "Neartown" }), await row("2", { city: "Fartown" })]);
  must((await rows(`select * from horsegpt.event_places_wanted(10)`)).length === 2, "two towns wanted");
  await db.query(`select horsegpt.event_place_found('Fartown', 'TX', 34, -97), horsegpt.event_place_found('Neartown', 'TX', 32.1, -97)`);
  must((await rows(`select * from horsegpt.event_places_wanted(10)`)).length === 0, "none wanted twice");
  await signIn(await member());
  const near = await find({ lat: 32, lng: -97, sort: "near", q: "sample hills" });
  must(near[0].city === "Neartown" && Math.abs(Number(near[0].miles) - 6.9) < 0.2 && Math.abs(Number(near[1].miles) - 138.2) < 1, JSON.stringify(near.map((x) => x.miles)));
  must((await find({ lat: 32, lng: -97, miles: 50, q: "sample hills" })).length === 1, "within 50 miles");
});
await finish();
