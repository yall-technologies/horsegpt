// Group 4 together: nothing the barn keeps may stop a horse, an area, a tool, a page or an account from being taken away.
// When one goes, the database empties or removes the lines that name it, one follow-up at a time, in an order nobody picks: it runs them by the
// internal names of its own triggers, which differ from one database to the next. So every removal here is tried in many shuffled orders.
// Usage: DATABASE_URL=postgres://... node supabase/test/rls_group4_deletes.mjs   (a superuser, on a throwaway database: it renames internal triggers, and rolls that back)
import pg from "pg";

// Its own copy of the database, dropped at the end. The barn has to be saved for real: Postgres looks at every link of a line again when the line was made in the same
// transaction, so a barn made and taken away in one go fails in places where a real one doesn't.
const main = new URL(process.env.DATABASE_URL), copy = new URL(main), side = new URL(main), NAME = `group4_deletes_${process.pid}`;
copy.pathname = `/${NAME}`; side.pathname = "/template1";
const server = new pg.Client({ connectionString: side.href });
await server.connect();
await server.query(`create database ${NAME} template "${main.pathname.slice(1)}"`);
process.env.DATABASE_URL = copy.href;
const { as, asOwner, check, db, finish, mustFail } = await import("./harness/rls-harness.mjs");
const { cnt, eq, ok, one, rows } = await import("./harness/barn_care-helpers.mjs");
const { add, chore, ranch } = await import("./harness/barn-app-helpers.mjs");

const ORDERS = 24;
const TABLES = ["barn_cameras", "barn_charges", "barn_files", "barn_horse_cards", "barn_horse_jobs", "barn_job_ticks", "barn_keep_apart", "barn_pins", "barn_repairs",
  "boarder_requests", "area_bookings", "checklists", "chore_details", "equipment", "field_jobs", "inventory_items", "shift_templates", "stock_moves",
  "stock_order_lines", "stock_orders", "turnout_groups", "turnout_ticks"];

/** A barn with a line in each table that names an area, a tool, a stock item, a horse or a person. Staff member S made most of them. */
async function fullBarn() {
  const w = await ranch(), b = { barn_id: w.barn }, by = (t, v) => add(w.S, t, { ...b, ...v }), own = (t, v) => add(w.O, t, { ...b, ...v });
  w.tool = await own("equipment", { kind: "other", kind_key: "tractor", name: "Tractor", site_id: w.far });
  w.item = await own("inventory_items", { kind: "grain", name: "Oats", unit: "bags", on_hand: 5, site_id: w.site });
  w.group = await own("turnout_groups", { name: "Geldings", place_id: w.field });
  await by("turnout_ticks", { group_id: w.group, on_date: "2026-12-26", out_by: w.S.id, out_at: "2026-12-26T14:00:00Z" });
  w.job = await own("barn_horse_jobs", { animal_id: w.dash, duty_key: "ride", user_id: w.S.id });
  await by("barn_job_ticks", { job_id: w.job, on_date: "2026-12-26" });
  w.repair = await by("barn_repairs", { title: "Broken latch", user_id: w.S.id, place_id: w.stall, equipment_id: w.tool });
  w.field_job = await own("field_jobs", { place_id: w.field, job_key: "spray", on_date: "2026-12-26", user_id: w.S.id, equipment_id: w.tool, stock_item_id: w.item });
  w.order = await own("stock_orders", { supplier: "Sample Feed" });
  await own("stock_order_lines", { order_id: w.order, name: "Oats", amount: 4, item_id: w.item });
  await own("barn_pins", { kind_key: "gate", name: "Front gate", lat: 32.2, lng: -98.2, site_id: w.site, place_id: w.arena });
  await own("barn_charges", { client_user_id: w.C.id, animal_id: w.rio, description: "Extra hay", cents: 500 });
  await own("barn_cameras", { name: "Aisle camera", stream_url: "https://example.com/aisle.m3u8", place_id: w.stall, animal_id: w.dash });
  await by("barn_files", { title: "Barn plan", kind: "blueprint", path: `user/${w.S.id}/plan.png`, site_id: w.site, place_id: w.stall });
  await by("barn_horse_cards", { animal_id: w.dash, handling: "Kicks" });
  await by("barn_keep_apart", { animal_a: [w.dash, w.rio].sort()[0], animal_b: [w.dash, w.rio].sort()[1], reason: "Kicks" });
  await by("shift_templates", { name: "Morning", starts: "06:00", ends: "10:00" });
  await own("checklists", { name: "Night check", place_id: w.stall });
  await chore(w.O, w, { place_id: w.stall, equipment_id: w.tool }, { place_id: w.stall, animal_id: w.dash });
  // What S set up is taken away with S's account, and S's name comes off the lines that use it. Each of these lines names S once and one thing S set up.
  // A line that names S twice can still stop the removal: Accounts and plans (PR 236) cures that by handing what staff set up to the barn's owner first. Until it is live, the
  // clean-up of closed accounts stays off.
  w.south = await by("barn_places", { kind: "other", kind_key: "hay_field", name: "South field", site_id: w.far });
  const tool = await by("equipment", { kind: "other", name: "Baler", site_id: w.far }), item = await by("inventory_items", { kind: "hay", name: "Hay", unit: "bales", on_hand: 20, site_id: w.far });
  const mares = await by("turnout_groups", { name: "Mares", place_id: w.south });
  w.uses = [["barn_repairs", await by("barn_repairs", { title: "Loose wire", place_id: w.south })], ["field_jobs", await by("field_jobs", { place_id: w.field, job_key: "bale", on_date: "2026-12-26", equipment_id: tool })],
    ["barn_pins", await by("barn_pins", { kind_key: "gate", name: "South gate", lat: 32.2, lng: -98.2, place_id: w.south })], ["stock_order_lines", await by("stock_order_lines", { order_id: w.order, name: "Hay", amount: 2, item_id: item })]];
  await own("turnout_ticks", { group_id: mares, on_date: "2026-12-26", in_by: w.S.id });
  await asOwner();
  await db.query("insert into horsegpt.boarder_requests (barn_id, animal_id, client_user_id, kind_key, details, created_by) values ($1, $2, $3, 'blanket', 'Blanket on tonight', $3)", [w.barn, w.rio, w.C.id]);
  await db.query("insert into horsegpt.area_bookings (barn_id, place_id, user_id, starts_at, ends_at, created_by) values ($1, $2, $3, '2090-01-02T14:00:00Z', '2090-01-02T15:00:00Z', $3)", [w.barn, w.arena, w.S.id]);
  return w;
}

/** The same shuffle every time for one number, so a failure can be run again. */
function shuffled(list, seed) {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) { seed = (Math.imul(seed, 1103515245) + 12345) & 0x7fffffff; const j = seed % (i + 1); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}
let follow;
async function setOrder(n) {
  follow ??= (await rows(`select oid::int, tgname from pg_trigger where tgisinternal and tgname like 'RI_ConstraintTrigger_a%' order by tgname`));
  const names = shuffled(follow.map((_, i) => `RI_ConstraintTrigger_a_${String(100000 + i)}`), n + 1);
  await db.query(`update pg_trigger t set tgname = x.name from unnest($1::int[], $2::text[]) x(id, name) where t.oid = x.id::oid`, [follow.map((f) => f.oid), names]);
  await db.query("update pg_class set relhastriggers = relhastriggers where relhastriggers"); // makes this connection read the new order
}
await db.query("begin");
const w = await fullBarn(), other = await fullBarn();
await db.query("commit");
const gone = async (table, column, id) => eq(await cnt(`select count(*) n from ${table} where ${column} = $1`, [id]), 0, `${table} still there`);

/** Runs one removal in every order, each from the same full barn, and says which order and which rule stopped it. */
async function everyOrder(remove) {
  const stopped = [];
  for (let n = 0; n < ORDERS; n++) {
    await db.query("savepoint one_order");
    try { await setOrder(n); await remove(); await db.query("set constraints all immediate"); }
    catch (e) { stopped.push(`order ${n}: ${e.message} (${e.table ?? ""} ${(e.where ?? "").split("\n")[0].slice(0, 90)})`); }
    await db.query("rollback to savepoint one_order");
  }
  ok(!stopped.length, `${stopped.length} of ${ORDERS} orders were stopped. ${stopped[0]}`);
}

await check("the barn really has a line in every table this file is about", async () => {
  const empty = [];
  for (const t of TABLES) if (!(await cnt(`select count(*) n from horsegpt.${t} where barn_id = $1`, [w.barn]))) empty.push(t);
  eq(empty, [], "tables with no line");
});

for (const [what, table, key] of [["a horse with work, a camera and a chore", "animals", "dash"], ["a boarder's horse with a charge and a request", "animals", "rio"], ["an area", "barn_places", "stall"],
  ["a hay field", "barn_places", "field"], ["a location", "barn_sites", "far"], ["a tool", "equipment", "tool"], ["a stock item", "inventory_items", "item"], ["a turnout group", "turnout_groups", "group"],
  ["the barn's own page", "profiles", "barn"]])
  await check(`${what} can be taken away, in every order`, () => everyOrder(async () => {
    await db.query(`delete from horsegpt.${table} where id = $1`, [w[key]]);
    await gone(`horsegpt.${table}`, "id", w[key]);
  }));

await check("a staff member's account can be taken away, in every order; the barn keeps its lines, with no name on them", () => everyOrder(async () => {
  const before = await cnt("select count(*) n from horsegpt.barn_repairs where barn_id = $1", [w.barn]);
  await db.query("delete from auth.users where id = $1", [w.S.id]);
  await gone("auth.users", "id", w.S.id);
  eq(await cnt("select count(*) n from horsegpt.barn_repairs where barn_id = $1", [w.barn]), before, "the repairs");
  eq(await one("select user_id, created_by from horsegpt.barn_repairs where id = $1", [w.repair]), { user_id: null, created_by: null }, "whose repair it was");
  await gone("horsegpt.barn_places", "id", w.south);
  for (const [t, id] of w.uses) eq((await one(`select created_by from horsegpt.${t} where id = $1`, [id])).created_by, null, `the ${t} line that used what they set up`);
}));

await check("the closed-account job takes the barn's owner away, page first, in every order", () => everyOrder(async () => {
  await db.query("update horsegpt.system_settings set value = 'true'::jsonb where key = 'delete_closed_accounts'");
  await db.query("select set_config('horsegpt.allow_status_change', 'on', true)");
  await db.query("update horsegpt.accounts set status = 'closed', closed_at = now() - interval '91 days', reactivate_until = now() - interval '1 day' where user_id = $1", [w.O.id]);
  eq((await one("select horsegpt.service_purge_closed_accounts() n")).n, 1, "accounts taken away");
  await gone("auth.users", "id", w.O.id);
  await gone("horsegpt.profiles", "id", w.barn);
}));

await check("the checks still hold for people: no area, tool or stock item of another barn, on a new line or a changed one", async () => {
  await as("authenticated", w.O.id);
  for (const [column, id, no] of [["place_id", other.stall, /HG_PLACE/], ["equipment_id", other.tool, /HG_TOOL/]])
    await mustFail(`update horsegpt.barn_repairs set ${column} = $2 where id = $1`, [w.repair, id], no);
  await mustFail("update horsegpt.field_jobs set stock_item_id = $2 where id = $1", [w.field_job, other.item], /HG_STOCK/);
  await mustFail("insert into horsegpt.barn_repairs (barn_id, title, place_id) values ($1, 'Gate', $2)", [w.barn, other.stall], /HG_PLACE/);
});

await check("nobody can take a name off a line, or put another on it", async () => {
  for (const who of [w.S, w.O]) for (const name of [null, w.O.id]) {
    await as("authenticated", who.id);
    await db.query("savepoint s");
    await db.query("update horsegpt.barn_repairs set created_by = $2 where id = $1", [w.repair, name]).catch(() => db.query("rollback to savepoint s"));
    await asOwner();
    eq((await one("select created_by from horsegpt.barn_repairs where id = $1", [w.repair])).created_by, w.S.id, "who made it");
  }
});
await finish(async () => { await server.query(`drop database ${NAME}`); await server.end(); });
