// Homestead: the household sees its lists, meals and chores; bills stay with the adults; a child's rides and allowance stay with the child and whoever answers for them.
import { finish } from "./harness/rls-harness.mjs";
import { birthDate, linkParent } from "./harness/profiles_social-helpers.mjs";
import { add, as, asOwner, assert, check, db, member, one, refused, rows, signedIn } from "./harness/land-helpers.mjs";

const tag = () => `t${Math.random().toString(36).slice(2, 12)}`;
const handled = async (id) => { const h = tag(); await asOwner(); await db.query("delete from horsegpt.handles where target_id = $1", [id]); await db.query("insert into horsegpt.handles (handle, target_kind, target_id, owner_id) values ($1, 'member', $2, $2)", [h, id]); return h; };
const sees = (t, id) => rows(`select 1 from horsegpt.${t} where id = $1`, [id]);
const invite = (place, handle, role) => one("select horsegpt.home_invite($1, $2, 'Test person', $3) as said", [place, handle, role]);
const INVITE = "select horsegpt.home_invite($1, $2, 'x', $3)";
const personOf = async (place, user) => (await one("select id from horsegpt.homestead_people where place_id = $1 and user_id = $2", [place, user])).id;
const attempt = async (sql, params) => { await db.query("savepoint t"); try { return await rows(sql, params); } catch { return 0; } finally { await db.query("rollback to savepoint t"); } };
/** A household: its owner, another adult, a teen whose linked parent is the owner, a child with no account, someone asked who hasn't answered, and a stranger. */
async function household() {
  await asOwner(); const p = {};
  for (const who of ["owner", "adult", "asked", "stranger"]) p[who] = await member();
  p.teen = await member({ is_18_plus: false, birth_date: birthDate(15) }); await linkParent(p.owner, p.teen);
  const h = {}; for (const who of ["adult", "teen", "asked"]) h[who] = await handled(p[who]);
  await signedIn(p.owner); p.place = (await one("insert into horsegpt.homestead_places (owner_id, place_label) values ($1, 'Test house') returning id", [p.owner])).id;
  assert((await invite(p.place, h.adult, "adult")).said === "asked" && (await invite(p.place, h.asked, "adult")).said === "asked" && (await invite(p.place, h.teen, "kid")).said === "in", "who has to answer");
  await signedIn(p.adult); await db.query("select horsegpt.home_answer($1, true)", [(await one("select id from horsegpt.homestead_people where user_id = $1", [p.adult])).id]);
  await signedIn(p.owner); p.tot = (await add("homestead_people", { place_id: p.place, name: "Test tot", role: "kid" })).id;
  p.id = {}; for (const who of ["owner", "adult", "teen"]) p.id[who] = await personOf(p.place, p[who]);
  return p;
}
const EVERYONE = ["owner", "adult", "teen", "asked", "stranger"], IN = ["owner", "adult", "teen"], ADULTS = ["owner", "adult"];
async function rules(table, make, change, { sees: may = IN, edits = ADULTS, removes = edits } = {}) {
  await check(`${table}: only the right people of the household see it, change it and remove it`, async () => {
    const p = await household(), row = await make(p);
    for (const who of EVERYONE) {
      await signedIn(p[who]);
      assert(await sees(table, row.id) === (may.includes(who) ? 1 : 0), `${who} sees`);
      if (change) assert(await attempt(`update horsegpt.${table} set ${change[0]} = $2 where id = $1`, [row.id, change[1]]) === (edits.includes(who) ? 1 : 0), `${who} changes`);
      assert(await attempt(`delete from horsegpt.${table} where id = $1`, [row.id]) === (removes.includes(who) ? 1 : 0), `${who} removes`);
    }
    await as("anon", null); await refused(`select 1 from horsegpt.${table}`, [], /permission denied/);
  });
}
const list = (p) => add("homestead_lists", { place_id: p.place, name: "Test shop" });
const chore = (p, more = {}) => add("homestead_chores", { place_id: p.place, title: "Test feed", due_on: "2027-01-05", ...more });
const ride = (p, rider, more = {}) => add("homestead_rides", { place_id: p.place, rider_id: rider, title: "Test school", on_date: "2099-01-05", pick_up_place: "North gate", ...more });

await rules("homestead_lists", list, ["name", "x"]);
await rules("homestead_items", async (p) => add("homestead_items", { place_id: p.place, list_id: (await list(p)).id, body: "Milk" }), ["body", "x"], { edits: IN });
await rules("homestead_meals", (p) => add("homestead_meals", { place_id: p.place, on_date: "2027-01-05", dish: "Chili" }), ["dish", "x"]);
await rules("homestead_chores", chore, ["title", "x"]);
await rules("homestead_dates", (p) => add("homestead_dates", { place_id: p.place, title: "Birthday", due_on: "2027-01-05" }), ["title", "x"]);
await rules("homestead_dates", (p) => add("homestead_dates", { place_id: p.place, kind: "bill", title: "Power", due_on: "2027-01-05" }), ["title", "x"], { sees: ADULTS });
await rules("homestead_allowance", (p) => add("homestead_allowance", { place_id: p.place, person_id: p.id.teen, title: "Test", amount_cents: 500 }), null, { sees: ["owner", "teen"], removes: ["owner"] });
await rules("homestead_rides", (p) => ride(p, p.id.teen), ["notes", "x"], { sees: ["owner", "teen"], edits: ["owner"] });

await check("the owner is the first person; a person is added, renamed and taken away only by who may, and the owner's own row stays", async () => {
  const p = await household();
  await signedIn(p.adult); assert(await attempt("delete from horsegpt.homestead_people where id = $1", [p.id.teen]) === 0, "an adult who doesn't answer for the teen removed them");
  assert(await attempt("update horsegpt.homestead_people set name = 'x' where id = $1", [p.id.teen]) === 0 && await attempt("update horsegpt.homestead_people set name = 'x' where id = $1", [p.tot]) === 1, "renaming");
  await refused("update horsegpt.homestead_people set role = 'adult' where id = $1", [p.tot], /permission denied/);
  assert(await attempt("delete from horsegpt.homestead_people where id = $1", [p.id.owner]) === 0, "the owner was removed");
  await signedIn(p.teen); assert(await attempt("delete from horsegpt.homestead_people where id = $1", [p.id.teen]) === 0, "a teen erased their own records");
  await signedIn(p.owner); assert(await attempt("delete from horsegpt.homestead_people where id = $1", [p.id.owner]) === 0 && await attempt("delete from horsegpt.homestead_people where id = $1", [p.id.teen]) === 1, "the owner's side");
  await refused("select horsegpt.home_answer($1, false)", [p.id.owner], /HG_NOT_FOUND/);
  await refused("insert into horsegpt.homestead_people (place_id, name, user_id) values ($1, 'x', $2)", [p.place, p.stranger], /row-level security/);
  await signedIn(p.stranger); await refused("insert into horsegpt.homestead_people (place_id, name) values ($1, 'x')", [p.place], /row-level security/);
});

await check("someone under 18 is only added through their linked parent, never as an adult", async () => {
  const p = await household(); await asOwner(); const teen = await member({ is_18_plus: false, birth_date: birthDate(15) }), h = await handled(teen), own = await handled(p.teen), parent = await member(), ph = await handled(parent), sh = await handled(p.stranger);
  await signedIn(p.owner); await refused(INVITE, [p.place, h, "kid"], /HG_PARENT/); await refused(INVITE, [p.place, own, "adult"], /HG_BAD_VALUE/); await refused(INVITE, [p.place, "nobody-at-all", "adult"], /HG_NO_MEMBER/);
  await signedIn(p.teen); await refused(INVITE, [p.place, h, "kid"], /HG_NOT_YOURS/);
  const theirs = (await one("insert into horsegpt.homestead_places (owner_id, place_label) values ($1, 'Teen place') returning id", [p.teen])).id; await refused(INVITE, [theirs, sh, "adult"], /HG_PARENT/);
  await asOwner(); await linkParent(parent, teen); await signedIn(p.owner); assert((await invite(p.place, ph, "adult")).said === "asked", "the parent is asked");
  await refused(INVITE, [p.place, h, "kid"], /HG_PARENT/); await signedIn(parent); await db.query("select horsegpt.home_answer($1, true)", [(await one("select id from horsegpt.homestead_people where user_id = $1", [parent])).id]);
  await signedIn(p.owner); assert((await invite(p.place, h, "kid")).said === "asked", "with their parent in it, they're asked");
});

await check("someone asked sees nothing until they say yes; leaving keeps their records and clears their calendar", async () => {
  const p = await household(); await signedIn(p.owner); const l = await list(p), d = await add("homestead_dates", { place_id: p.place, title: "Test repair", kind: "repair", due_on: "2099-01-05" });
  const mine = async (who) => { await asOwner(); return rows("select 1 from horsegpt.calendar_events where source_id = $1 and created_by = $2 and status = 'open'", [d.id, p[who]]); };
  assert(await mine("adult") === 1 && await mine("teen") === 1 && await mine("asked") === 0, "who has it on their calendar");
  await signedIn(p.asked); assert(await sees("homestead_lists", l.id) === 0, "asked but not in"); const ask = (await one("select id from horsegpt.homestead_people where user_id = $1", [p.asked])).id;
  await db.query("select horsegpt.home_answer($1, true)", [ask]); assert(await sees("homestead_lists", l.id) === 1, "in"); assert(await mine("asked") === 1, "their calendar");
  await signedIn(p.asked); await db.query("select horsegpt.home_answer($1, false)", [ask]); assert(await sees("homestead_lists", l.id) === 0, "still in"); assert(await mine("asked") === 0, "still on their calendar");
  await signedIn(p.stranger); await refused("select horsegpt.home_answer($1, true)", [ask], /HG_NOT_FOUND/);
});

await check("a chore that pays waits for whoever answers for the child, then writes the allowance and comes round again", async () => {
  const p = await household(); await signedIn(p.owner); const c = await chore(p, { person_id: p.id.teen, allowance_cents: 500, every_days: 7, due_on: "2020-01-01" }), free = await chore(p, { title: "Trash" }), tot = await chore(p, { person_id: p.tot, allowance_cents: 100 });
  const done = async (id) => (await one("select horsegpt.home_chore_done($1) as r", [id])).r;
  await signedIn(p.teen); await refused("select horsegpt.home_chore_done($1)", [tot.id], /HG_NOT_YOURS/); assert(await done(free.id) === "done" && await done(c.id) === "waiting" && await done(c.id) === "waiting", "what it says");
  await refused("select horsegpt.home_chore_ok($1, true)", [c.id], /HG_PARENT/); await signedIn(p.adult); await refused("select horsegpt.home_chore_ok($1, true)", [c.id], /HG_PARENT/);
  await signedIn(p.owner); await db.query("select horsegpt.home_chore_ok($1, true)", [c.id]);
  const x = await one("select done_at, due_on > current_date as ahead from horsegpt.homestead_chores where id = $1", [c.id]); assert(x.done_at === null && x.ahead, "it doesn't come round again");
  assert(Number((await one("select sum(amount_cents) as n from horsegpt.homestead_allowance where person_id = $1", [p.id.teen])).n) === 500, "the allowance");
  await refused("select horsegpt.home_chore_ok($1, true)", [c.id], /HG_NOT_FOUND/); await signedIn(p.stranger); await refused("select horsegpt.home_chore_done($1)", [tot.id], /HG_NOT_FOUND/);
});

await check("a driver who doesn't answer for the child gets the day, never the place or the time", async () => {
  const p = await household(); await signedIn(p.owner); const r = await ride(p, p.id.teen, { driver_id: p.id.adult, pick_up_time: "3:15" });
  await signedIn(p.adult); assert(await sees("homestead_rides", r.id) === 0, "the driver sees the row"); const d = await one("select * from horsegpt.home_my_drives()");
  assert(d.ride_id === r.id && !JSON.stringify(d).includes("North gate") && !JSON.stringify(d).includes("3:15"), JSON.stringify(d));
  await refused("insert into horsegpt.homestead_rides (place_id, rider_id, title, on_date) values ($1, $2, 'x', current_date)", [p.place, p.id.teen], /row-level security/);
  await signedIn(p.stranger); assert(await rows("select * from horsegpt.home_my_drives()") === 0, "a stranger has drives");
});

await check("a chore, a ride or a date can't be put on someone in another household, and asking twice tells them once", async () => {
  const p = await household(), q = await household(); await signedIn(p.owner);
  await refused("insert into horsegpt.homestead_rides (place_id, rider_id, driver_id, title, on_date) values ($1, $2, $3, 'x', current_date)", [p.place, p.id.owner, q.id.adult], /foreign key/);
  for (const t of ["homestead_chores", "homestead_dates"]) await refused(`insert into horsegpt.${t} (place_id, person_id, title, due_on) values ($1, $2, 'x', current_date)`, [p.place, q.id.adult], /foreign key/);
  await asOwner(); const h = await handled(p.asked); await signedIn(p.owner); await invite(p.place, h, "adult"); await invite(p.place, h, "adult");
  await asOwner(); assert(await rows("select 1 from horsegpt.notifications where user_id = $1 and kind = 'household_ask'", [p.asked]) === 1, "told more than once");
  await signedIn(p.owner); const r = await ride(p, p.id.owner, { driver_id: p.tot }); await db.query("delete from horsegpt.homestead_people where id = $1", [p.tot]);
  assert((await one("select driver_id from horsegpt.homestead_rides where id = $1", [r.id])).driver_id === null, "the ride went with its driver");
});

await check("a date done comes round again by its own step, and only an adult marks it", async () => {
  const p = await household(); await signedIn(p.owner); const d = await add("homestead_dates", { place_id: p.place, kind: "bill", title: "Power", due_on: "2027-01-31", on_day: 31, repeats: "month" });
  await signedIn(p.teen); await refused("select horsegpt.home_date_done($1)", [d.id], /HG_NOT_FOUND/);
  await signedIn(p.adult); await db.query("select horsegpt.home_date_done($1)", [d.id]);
  const x = await one("select due_on::text, done_at from horsegpt.homestead_dates where id = $1", [d.id]); assert(x.due_on === "2027-02-28" && x.done_at === null, JSON.stringify(x));
  await db.query("select horsegpt.home_date_done($1)", [d.id]); const y = await one("select due_on::text from horsegpt.homestead_dates where id = $1", [d.id]); assert(y.due_on === "2027-03-31", `after February: ${y.due_on}`);
});
await finish();
