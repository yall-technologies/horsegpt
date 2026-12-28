// Barn manager, part 6: together with the apps before it. A feed plan its owner keeps stays off the TV, Download my data holds what the barn keeps
// about a member and nothing that is somebody else's, and two copies of a horse take both the health and the barn rows along.
// Usage: DATABASE_URL=postgres://... node supabase/test/rls_barn_app_6.mjs
import { as, check, db, finish, mustFail } from "./harness/rls-harness.mjs";
import { cnt, eq, ok, world } from "./harness/barn_care-helpers.mjs";
import { AT, add, call, chore, ranch } from "./harness/barn-app-helpers.mjs";

const service = async (sql, params = []) => { await as("service_role", null); return (await db.query(sql, params)).rows[0]; };
const admin = async (sql, params = []) => { await db.query("reset role"); return (await db.query(sql, params)).rows; };
const mine = async (who) => (await call(who, "select horsegpt.my_data_export() x"))[0].x;

await check("a feed plan the owner keeps to themselves is off the barn TV, and back once they open it again", async () => {
  const w = await ranch();
  const tv = (await service("select horsegpt.barn_screen_start() r")).r;
  await call(w.S, "select horsegpt.barn_screen_pair($1, $2, 'Aisle')", [w.barn, tv.code]);
  await add(w.O, "feed_plans", { animal_id: w.dash, feeding_time: "morning" });
  await add(w.C, "feed_plans", { animal_id: w.rio, feeding_time: "morning" });
  const fed = async () => (await service("select horsegpt.barn_screen_read($1, '2026-12-26') r", [tv.secret])).r.feed.map((f) => f.horse);
  eq(await fed(), ["Dash", "Rio"], "both");
  const keep = (to) => admin("insert into horsegpt.horse_field_settings (animal_id, group_key, audience) values ($1, 'feed', $2) on conflict (animal_id, group_key) do update set audience = excluded.audience", [w.rio, to]);
  await keep("owner");
  eq(await fed(), ["Dash"], "kept by the owner");
  eq((await call(w.S, "select 1 from horsegpt.feed_plans where animal_id = $1", [w.rio])).length, 0, "the team's own feed list says the same");
  await keep("team");
  eq(await fed(), ["Dash", "Rio"], "open again");
});

await check("a care sheet link is for somebody who may see the horse's health records, and a stranger can't make one", async () => {
  const w = await ranch(), sql = "select horsegpt.health_share_add($1, $2, now() + interval '1 day') id";
  ok((await call(w.O, sql, [w.dash, `${w.O.id}/care-share/a.csv`]))[0].id, "the owner's link");
  for (const who of [w.N, w.X]) {
    eq((await call(who, "select horsegpt.can_see_horse($1, 'health') may", [w.dash]))[0].may, false, "what the page asks first");
    await mustFail(sql, [w.dash, `${who.id}/care-share/a.csv`], /HG_NOT_YOURS/);
  }
});

await check("Download my data: the barn's owner gets the barn's records, with names and never ids or secrets", async () => {
  const w = await ranch();
  const pin = await add(w.O, "barn_pins", { barn_id: w.barn, site_id: w.site, kind_key: "gate", name: "Front gate", lat: 32.2, lng: -98.2 });
  await call(w.O, "select horsegpt.barn_code_set($1, '4471')", [pin]);
  await call(w.S, "select horsegpt.barn_pin_save($1, '8264')", [w.barn]);
  const tv = (await service("select horsegpt.barn_screen_start() r")).r;
  await call(w.O, "select horsegpt.barn_screen_pair($1, $2, 'Aisle')", [w.barn, tv.code]);
  await add(w.S, "barn_repairs", { barn_id: w.barn, title: "Broken latch", user_id: w.S.id });
  const order = await add(w.O, "stock_orders", { barn_id: w.barn, supplier: "Sample Feed" });
  await add(w.O, "stock_order_lines", { barn_id: w.barn, order_id: order, name: "Oats", amount: 4 });
  const job = await add(w.O, "barn_horse_jobs", { barn_id: w.barn, animal_id: w.dash, duty_key: "ride", user_id: w.S.id });
  await add(w.S, "barn_job_ticks", { barn_id: w.barn, job_id: job, on_date: "2026-12-26" });
  await add(w.O, "barn_charges", { barn_id: w.barn, client_user_id: w.C.id, animal_id: w.rio, description: "Extra hay", cents: 500 });
  // Row ids and the fractions of a second go first: four digits of a code can turn up in one of them by chance.
  const x = await mine(w.O), text = JSON.stringify(x).replace(/[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}/g, "id").replace(/(:\d\d)\.\d+/g, "$1");
  eq([x.barn_locations.length, x.barn_map_pins.length, x.barn_repairs.length, x.barn_stock_orders[0].lines.length, x.barn_horse_jobs[0].ticks.length, x.barn_charges[0].cents, x.barn_screens[0].name],
    [2, 1, 1, 1, 1, 500, "Aisle"], "what is in it");
  ok(x.barn_repairs[0].given_to && !("user_id" in x.barn_repairs[0]), "a person shows by name");
  for (const [what, secret] of [["the gate code", "4471"], ["a PIN", "8264"], ["the TV's secret", tv.secret], ["the TV's code", tv.code]]) ok(!text.includes(secret), `${what} is in the download`);
  for (const id of [w.S.id, w.C.id]) ok(!["barn_repairs", "barn_horse_jobs", "barn_charges", "barn_stock_orders"].some((k) => JSON.stringify(x[k]).includes(id)), "somebody's id is in the download");
});

await check("Download my data: staff, a boarder and a stranger get only the rows that are theirs", async () => {
  const w = await ranch();
  await add(w.O, "barn_repairs", { barn_id: w.barn, title: "Broken latch", user_id: w.S.id });
  await add(w.O, "barn_member_cards", { barn_id: w.barn, user_id: w.S.id, notes: "Allergic to bees" });
  await add(w.O, "barn_horse_cards", { barn_id: w.barn, animal_id: w.dash, handling: "Kicks" });
  await admin("insert into horsegpt.barn_horse_cards (barn_id, animal_id, handling, created_by) values ($1, $2, 'Kind', $3)", [w.barn, w.rio, w.O.id]);
  await add(w.O, "barn_charges", { barn_id: w.barn, client_user_id: w.C.id, animal_id: w.rio, description: "Extra hay", cents: 500 });
  const id = await chore(w.O, w, { assignees: [w.S.id] }, {});
  await call(w.S, "select horsegpt.chore_report($1, $2, 'done')", [id, AT]);
  const [staff, boarder, stranger] = [await mine(w.S), await mine(w.C), await mine(w.X)];
  eq([staff.barn_team_notes.length, staff.barn_team_notes[0].notes, staff.barn_chore_reports.length], [1, "Allergic to bees", 1], "the staff member's own");
  for (const k of ["barn_repairs", "barn_locations", "barn_charges", "barn_horse_care_sheets", "barn_chores"]) eq(staff[k], [], `staff: ${k}`);
  eq([boarder.barn_charges, boarder.barn_repairs, boarder.barn_team_notes], [[], [], []], "the boarder");
  eq(boarder.barn_horse_care_sheets.map((c) => c.animal_id), [w.rio], "the boarder's own horse, and no other");
  for (const [k, v] of Object.entries(stranger)) if (k.startsWith("barn_") || k === "farms_pinned") eq(v, [], `a stranger: ${k}`);
  await as("authenticated", w.S.id);
  await mustFail("select horsegpt.barn_my_data()", [], /permission denied/);
});

await check("two copies put together take the health rows and the barn rows along, and both come back", async () => {
  const w = await world();
  const own = async () => { const id = await add(w.O, "animals", { name: "Sample Echo" }); await call(w.O, "update horsegpt.animals set farm_id = $2 where id = $1", [id, w.barn]); return id; };
  const kept = await own(), copy = await own();
  await call(w.O, "select horsegpt.health_share_add($1, $2, now() + interval '1 day')", [copy, `${w.O.id}/care-share/m.csv`]);
  await add(w.O, "barn_horse_cards", { barn_id: w.barn, animal_id: copy, handling: "Kicks" });
  const at = async (id) => { await admin("select 1"); return [await cnt("select count(*) n from horsegpt.health_shares where animal_id = $1", [id]), await cnt("select count(*) n from horsegpt.barn_horse_cards where animal_id = $1", [id])]; };
  const { r } = (await call(w.O, "select horsegpt.horse_merge($1, $2) r", [kept, copy]))[0];
  eq([await at(kept), await at(copy)], [[1, 1], [0, 0]], "moved");
  await call(w.O, "select horsegpt.horse_unmerge($1)", [r.id]);
  eq([await at(kept), await at(copy)], [[0, 0], [1, 1]], "back");
});
await finish();
