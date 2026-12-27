// Barn manager, part 5: work a phone kept with no signal, announcements for one location, and how often a priced chore repeats.
// Usage: DATABASE_URL=postgres://... node supabase/test/rls_barn_app_5.mjs
import { randomUUID } from "node:crypto";
import { as, check, db, finish, mustFail } from "./harness/rls-harness.mjs";
import { cnt, eq, one } from "./harness/barn_care-helpers.mjs";
import { AT, add, call, chore, ranch } from "./harness/barn-app-helpers.mjs";

const memberSet = (w, who, set) => call(w.O, `select horsegpt.barn_member_update((select id from horsegpt.barn_members where barn_id = $1 and user_id = $2), ${set})`, [w.barn, who.id]);
const ago = (hours) => new Date(Date.now() - hours * 3_600_000).toISOString();
const clock = async (who, w, dir, at, ref = randomUUID()) => (await call(who, "select horsegpt.barn_clock_late($1, $2, $3, $4, 'early feed') id", [w.barn, dir, at, ref]))[0].id;
const mine = (who) => call(who, "select clock_in, clock_out, away_why, job from horsegpt.time_entries order by clock_in");

// ---- clocking in and out later
await check("a clock in and out sent later lands once, at the time it happened, and says where the time came from", async () => {
  const w = await ranch(), start = ago(9), end = ago(1), one = randomUUID(), two = randomUUID();
  const id = await clock(w.S, w, "in", start, one);
  eq(await clock(w.S, w, "in", start, one), id, "sent twice, one entry");
  eq(await clock(w.S, w, "out", end, two), id, "the same entry");
  await clock(w.S, w, "out", end, two);
  const all = await mine(w.S);
  eq(all.map((r) => [r.clock_in.toISOString(), r.clock_out.toISOString(), r.job]), [[start, end, "early feed"]], "the hours");
  eq(all[0].away_why, "No signal: the time came from the phone", "what the manager reads");
  eq((await mine(w.O)).length, 1, "the owner sees it");
});
await check("late hours can't be old, ahead of the clock, on top of other hours, or anybody else's", async () => {
  const w = await ranch();
  await clock(w.S, w, "in", ago(9)); await clock(w.S, w, "out", ago(5));
  await as("authenticated", w.S.id);
  const late = "select horsegpt.barn_clock_late($1, $2, $3, gen_random_uuid())";
  await mustFail(late, [w.barn, "in", ago(100)], /HG_TOO_OLD/);
  await mustFail(late, [w.barn, "in", ago(-1)], /HG_TIME/);
  await mustFail(late, [w.barn, "in", ago(7)], /HG_ALREADY_IN/);
  await mustFail(late, [w.barn, "out", ago(1)], /HG_NOT_IN/);
  await mustFail(late, [w.barn, "sideways", ago(1)], /HG_DIR/);
  for (const who of [w.C, w.X]) { await as("authenticated", who.id); await mustFail(late, [w.barn, "in", ago(1)], /HG_NOT_ALLOWED/); }
  await as("anon", null);
  await mustFail(late, [w.barn, "in", ago(1)], /permission denied/);
});

// ---- stock
await check("a stock change sent twice counts once, and only by people who can change stock", async () => {
  const w = await ranch(), ref = randomUUID();
  const hay = await add(w.O, "inventory_items", { barn_id: w.barn, kind: "hay", name: "Hay", unit: "bales", on_hand: 20 });
  const use = async (who, r) => Number((await call(who, "select horsegpt.stock_change_once($1, $2, 3, 'used') n", [r, hay]))[0].n);
  eq([await use(w.S, ref), await use(w.S, ref)], [17, 17], "once"); eq(await use(w.S, randomUUID()), 14, "a new change counts");
  await as("authenticated", w.C.id);
  await mustFail("select horsegpt.stock_change_once(gen_random_uuid(), $1, 3, 'used')", [hay], /HG_NOT_ALLOWED/);
  eq((await call(w.C, "select 1 from horsegpt.barn_late_sends")).length, 0, "a refused change leaves no mark");
  await as("authenticated", w.S.id);
  await mustFail("select horsegpt.stock_change_once($1, $2, 500, 'used')", [randomUUID(), hay], /HG_NOT_ENOUGH/);
  eq(await cnt("select count(*) n from horsegpt.barn_late_sends"), 2, "their own marks");
  await mustFail("insert into horsegpt.barn_late_sends (id, user_id, what) values (gen_random_uuid(), $1, 'stock')", [w.O.id], /row-level security/);
});

// ---- announcements for one location
const barnAtTwo = async () => {
  const w = await ranch();
  const farStall = await add(w.O, "barn_places", { barn_id: w.barn, kind: "stall", name: "Far 1", site_id: w.far });
  await add(w.O, "barn_member_cards", { barn_id: w.barn, user_id: w.S.id, site_ids: [w.site] });
  await add(w.O, "place_assignments", { barn_id: w.barn, place_id: farStall, animal_id: w.rio });
  return w;
};
const say = async (who, w, site, audience = "everyone") => (await call(who, "select horsegpt.barn_announce_at($1, $2, 'Water off', 'Until noon', $3) id", [w.barn, audience, site]))[0].id;
const reads = async (who, id) => [(await call(who, "select 1 from horsegpt.barn_announcements_list() where id = $1", [id])).length, (await call(who, "select 1 from horsegpt.barn_announcements where id = $1", [id])).length];
const told = (id) => cnt("select count(*) n from horsegpt.notifications where ref_id = $1", [id]);

await check("a notice for one location reaches the people there, and nobody else reads it", async () => {
  const w = await barnAtTwo();
  const home = await say(w.O, w, w.site), far = await say(w.M, w, w.far);
  // S is put down for home, Rio's owner boards at the far place, and N is put down for no location.
  eq([await reads(w.S, home), await reads(w.S, far)], [[1, 1], [0, 0]], "staff at home");
  eq([await reads(w.C, home), await reads(w.C, far)], [[0, 0], [1, 1]], "the boarder at the far place");
  eq([await reads(w.N, home), await reads(w.N, far)], [[1, 1], [1, 1]], "staff with no location hear both");
  eq([await reads(w.O, far), await reads(w.X, home)], [[1, 1], [0, 0]], "the owner, and a stranger");
  await db.query("reset role");
  eq([(await one("select sent_count from horsegpt.barn_announcements where id = $1", [home])).sent_count, await told(home)], [3, 3], "M, S and N were told");
});
await check("a boarder whose horse has no stall yet hears every location", async () => {
  const w = await ranch(), id = await say(w.O, w, w.site, "clients");
  eq(await reads(w.C, id), [1, 1], "the boarder"); eq(await reads(w.S, id), [0, 0], "staff, since it is for boarders");
});
await check("only the owner or a manager sends one, to a location of that barn, a set number a day", async () => {
  const w = await ranch(), other = await ranch(), q = "select horsegpt.barn_announce_at($1, 'everyone', 'Hi', 'There', $2)";
  for (const who of [w.S, w.C, w.X]) { await as("authenticated", who.id); await mustFail(q, [w.barn, w.site], /HG_NOT_ALLOWED/); }
  await as("authenticated", w.O.id);
  for (const site of [other.site, null]) await mustFail(q, [w.barn, site], /HG_SITE/);
  await db.query("reset role");
  await db.query("update horsegpt.system_settings set value = '1' where key = 'barn_announcements_per_day'");
  await say(w.O, w, w.site);
  await as("authenticated", w.O.id);
  await mustFail(q, [w.barn, w.site], /HG_RATE_LIMIT/);
});
await check("taking a location away leaves its notices for the whole barn", async () => {
  const w = await barnAtTwo(), id = await say(w.O, w, w.far);
  eq(await reads(w.S, id), [0, 0], "before");
  await db.query("reset role"); await db.query("update horsegpt.barn_announcements set site_id = null where id = $1", [id]);
  eq(await reads(w.S, id), [1, 1], "after");
});

// ---- a priced chore
await check("only money access changes how often a priced chore repeats; the staff still change the rest of it", async () => {
  const w = await ranch(), NO = /only somebody with money access can change how often it repeats/;
  const priced = await chore(w.O, w, {}, { client_user_id: w.C.id, charge_cents: 900 }), plain = await chore(w.O, w);
  const set = (id, what) => [`update horsegpt.calendar_events set ${what} where id = $1`, [id]];
  await as("authenticated", w.S.id);
  for (const what of ["repeat_freq = 'daily'", "repeat_freq = 'weekly', repeat_byday = '{1,3}'", "title = 'Ride', repeat_freq = 'daily'"]) await mustFail(...set(priced, what), NO);
  await call(w.S, ...set(priced, "title = 'Extra ride', repeat_freq = 'none', starts_at = starts_at + interval '1 hour'"));
  await call(w.S, ...set(plain, "repeat_freq = 'daily'"));
  await call(w.O, ...set(priced, "repeat_freq = 'daily'"));
  await as("authenticated", w.S.id);
  await mustFail(...set(priced, "repeat_interval = 2"), NO);
  await memberSet(w, w.S, "p_can_see_money => true");
  await call(w.S, ...set(priced, "repeat_freq = 'none'"));
  eq((await call(w.O, "select title, repeat_freq from horsegpt.calendar_events where id = $1", [priced]))[0], { title: "Extra ride", repeat_freq: "none" }, "the chore");
  await call(w.S, "select horsegpt.chore_report($1, $2::timestamptz + interval '1 hour')", [priced, AT]);
  eq((await call(w.O, "select cents::int c from horsegpt.barn_charges")).map((r) => r.c), [900], "billed once");
});
await finish();
