// Barn manager, part 3: repairs, field work, orders, bookings, boarder requests, bills, linked ranches, splitting and moving.
// Usage: DATABASE_URL=postgres://... node supabase/test/rls_barn_app_3.mjs
import { as, check, db, finish, mustFail } from "./harness/rls-harness.mjs";
import { cnt, eq, ok, one, world } from "./harness/barn_care-helpers.mjs";
import { AT, add, call, chore, ranch, setSwitch } from "./harness/barn-app-helpers.mjs";

await check("a repair that repeats comes back with its next date, and its tool is marked here again", async () => {
  const w = await ranch();
  const tool = await add(w.O, "equipment", { barn_id: w.barn, kind: "other", kind_key: "tractor", name: "Tractor", state: "repair" });
  const id = await add(w.S, "barn_repairs", { barn_id: w.barn, title: "Oil change", equipment_id: tool, due_on: "2027-01-31", repeat_every: "monthly" });
  eq((await call(w.S, "select horsegpt.barn_repair_done($1, '2027-01-20', 4500)::text d", [id]))[0].d, "2027-02-28", "next date");
  eq((await one("select state from horsegpt.equipment where id = $1", [tool])).state, "here", "the tool");
  await mustFail("select horsegpt.barn_repair_done($1, '2027-01-20')", [id], /HG_DONE/);
});
await check("bales from a field go into stock once", async () => {
  const w = await ranch();
  const hay = await add(w.O, "inventory_items", { barn_id: w.barn, kind: "hay", name: "Home hay", unit: "bales", on_hand: 10, site_id: w.far });
  const job = await add(w.O, "field_jobs", { barn_id: w.barn, place_id: w.field, job_key: "bale", on_date: "2026-12-26", cutting: 2 });
  await call(w.S, "select horsegpt.field_job_done($1, 250, $2)", [job, hay]);
  eq((await one("select on_hand::int n from horsegpt.inventory_items where id = $1", [hay])).n, 260, "on hand");
  await mustFail("select horsegpt.field_job_done($1, 250, $2)", [job, hay], /HG_DONE/);
});
await check("a received order goes into stock once, new things included", async () => {
  const w = await ranch();
  const grain = await add(w.O, "inventory_items", { barn_id: w.barn, kind: "grain", name: "Senior feed", unit: "bags", on_hand: 1 });
  const o = await add(w.O, "stock_orders", { barn_id: w.barn, supplier: "Feed store" });
  await add(w.O, "stock_order_lines", { barn_id: w.barn, order_id: o, item_id: grain, name: "Senior feed", amount: 9, cost_cents: 2600 });
  await add(w.O, "stock_order_lines", { barn_id: w.barn, order_id: o, name: "Paper towels", amount: 2 });
  eq((await call(w.O, "select horsegpt.stock_order_receive($1) n", [o]))[0].n, 2, "lines");
  eq((await one("select on_hand::int n from horsegpt.inventory_items where id = $1", [grain])).n, 10, "on hand");
  ok(await one("select 1 from horsegpt.inventory_items where name = 'Paper towels' and barn_id = $1", [w.barn]), "the new thing");
  await mustFail("select horsegpt.stock_order_receive($1)", [o], /HG_DONE/);
});
await check("an arena can't be booked twice at once, or by somebody not on the barn", async () => {
  const w = await ranch();
  const book = "select horsegpt.area_book($1, now() + interval '1 day' + $2::interval, now() + interval '1 day' + $3::interval) b";
  const mine = (await call(w.C, book, [w.arena, "0 hours", "1 hour"]))[0].b;
  await as("authenticated", w.S.id);
  await mustFail(book, [w.arena, "30 minutes", "2 hours"], /HG_TAKEN/);
  await mustFail(book, [w.stall, "0 hours", "1 hour"], /HG_NOT_ALLOWED/);
  await call(w.S, book, [w.arena, "1 hour", "2 hours"]);
  await as("authenticated", w.X.id);
  await mustFail(book, [w.arena, "5 hours", "6 hours"], /HG_NOT_ALLOWED/);
  await as("authenticated", w.S.id);
  eq((await db.query("delete from horsegpt.area_bookings where id = $1", [mine])).rowCount, 0, "staff can't drop somebody else's booking");
});
await check("a boarder's request becomes a chore, the price is billed after it is done, and it is billed once", async () => {
  const w = await ranch();
  await as("authenticated", w.C.id);
  await mustFail("select horsegpt.boarder_ask($1, 'bath', $2)", [w.barn, w.dash], /HG_NOT_ALLOWED/);
  const r = (await call(w.C, "select horsegpt.boarder_ask($1, 'bath', $2, '2026-12-27', 'Bath before the show') r", [w.barn, w.rio]))[0].r;
  await as("authenticated", w.S.id);
  await mustFail("select horsegpt.boarder_answer($1, 'yes', 'UTC', 2500)", [r], /money access/);
  await call(w.O, "select horsegpt.boarder_answer($1, 'yes', 'UTC', 2500, 'Will do', $2)", [r, w.S.id]);
  const e = await one("select event_id from horsegpt.boarder_requests where id = $1", [r]);
  for (let i = 0; i < 2; i++) await call(w.S, "select horsegpt.chore_report($1, '2026-12-27T00:00:00Z')", [e.event_id]);
  await as("authenticated", w.S.id);
  await mustFail("select horsegpt.barn_charges_bill($1, $2, '2026-12-01')", [w.barn, w.C.id], /HG_NOT_ALLOWED/);
  eq((await call(w.S, "select 1 from horsegpt.barn_charges")).length, 0, "staff without money access see no charges");
  eq((await call(w.O, "select horsegpt.barn_charges_bill($1, $2, '2026-12-01') n", [w.barn, w.C.id]))[0].n, 1, "lines billed");
  await mustFail("select horsegpt.barn_charges_bill($1, $2, '2026-12-01')", [w.barn, w.C.id], /HG_NOTHING/);
  eq(await cnt("select sum(amount_cents) n from horsegpt.invoice_lines"), 2500, "the invoice");
});
await check("putting a chore back takes its unbilled charge with it", async () => {
  const w = await ranch();
  const id = await chore(w.O, w, {}, { client_user_id: w.C.id, charge_cents: 900 });
  await call(w.S, "select horsegpt.chore_report($1, $2)", [id, AT]);
  await call(w.S, "select horsegpt.chore_reopen($1, $2)", [id, AT]);
  eq((await call(w.O, "select 1 from horsegpt.barn_charges")).length, 0, "charges left");
});
await check("two owners link ranches only when both say yes; then each team sees the other's areas", async () => {
  const w = await ranch(), z = await world();
  await db.query("reset role");
  await db.query("update horsegpt.profiles set visibility = 'members', audience = 'members' where id = $1", [z.barn]);
  await add(z.O, "barn_places", { barn_id: z.barn, kind: "pasture", name: "Their pasture", acres: 12 });
  eq((await call(w.O, "select horsegpt.barn_link_ask($1, $2) s", [w.barn, z.barn]))[0].s, "asked", "first");
  eq((await call(w.S, "select areas from horsegpt.barn_linked($1)", [w.barn]))[0].areas, [], "before the yes");
  const id = (await call(z.O, "select link_id from horsegpt.barn_linked($1) where can_answer", [z.barn]))[0].link_id;
  await as("authenticated", w.O.id);
  await mustFail("select horsegpt.barn_link_answer($1, true)", [id], /HG_NOT_ALLOWED/);
  await call(z.O, "select horsegpt.barn_link_answer($1, true)", [id]);
  eq((await call(w.S, "select areas -> 0 ->> 'name' n from horsegpt.barn_linked($1)", [w.barn]))[0].n, "Their pasture", "after the yes");
  await setSwitch("barn_sub_ranches", false);
  eq((await call(w.S, "select 1 from horsegpt.barn_linked($1)", [w.barn])).length, 0, "switched off");
});
await check("splitting a ranch moves a location with its areas, horses, stock and history, and only the owner can", async () => {
  const w = await ranch();
  const far = await add(w.O, "barn_places", { barn_id: w.barn, kind: "pasture", name: "Far pasture", site_id: w.far });
  await add(w.O, "place_assignments", { barn_id: w.barn, place_id: far, animal_id: w.rio, starts_on: "2026-01-01" });
  await add(w.O, "inventory_items", { barn_id: w.barn, kind: "hay", name: "Far hay", on_hand: 5, site_id: w.far });
  await as("authenticated", w.M.id);
  await mustFail("select horsegpt.barn_split_do($1, 'North Draw', $2)", [w.barn, [w.far]], /HG_OWNER_ONLY/);
  const look = (await call(w.O, "select horsegpt.barn_split_look($1, $2) l", [w.barn, [w.far]]))[0].l;
  eq([look.locations, look.areas, look.horses, look.stock], [1, 2, 1, 1], "the look first");
  const n = (await call(w.O, "select horsegpt.barn_split_do($1, 'North Draw', $2) n", [w.barn, [w.far]]))[0].n;
  for (const [t, want] of [["barn_places", 2], ["place_assignments", 1], ["inventory_items", 1], ["barn_sites", 1], ["stock_moves", 1]]) eq((await call(w.O, `select 1 from horsegpt.${t} where barn_id = $1`, [n])).length, want, t);
  eq((await call(w.O, "select 1 from horsegpt.barn_places where barn_id = $1", [w.barn])).length, 2, "what stayed");
  eq((await call(w.S, "select 1 from horsegpt.my_barns()")).length, 2, "the team is on both");
  eq((await call(w.C, "select horsegpt.barn_can($1) c", [n]))[0].c, true, "the boarder went with the horse");
});
await check("moving horses to another ranch needs both ranches and the horse's own owner", async () => {
  const w = await ranch();
  await as("authenticated", w.O.id);
  const two = (await one("insert into horsegpt.profiles (kind, slug, name) values ('farm', 'second-draw-test', 'Second Draw') returning id")).id;
  await add(w.O, "place_assignments", { barn_id: w.barn, place_id: w.stall, animal_id: w.dash, starts_on: "2026-01-01" });
  await mustFail("select horsegpt.barn_horses_move($1, $2, $3)", [w.barn, two, [w.rio]], /HG_OWNER_ONLY/);
  await call(w.O, "select horsegpt.barn_horses_move($1, $2, $3)", [w.barn, two, [w.dash]]);
  eq((await call(w.O, "select horsegpt.animal_in_barn($1, $2) a, horsegpt.animal_in_barn($1, $3) b", [w.dash, two, w.barn]))[0], { a: true, b: false }, "where it is");
  eq((await call(w.O, "select 1 from horsegpt.place_assignments where animal_id = $1 and ends_on is null", [w.dash])).length, 0, "the old stall");
  await as("authenticated", w.M.id);
  await mustFail("select horsegpt.barn_horses_move($1, $2, $3)", [two, w.barn, [w.dash]], /HG_NOT_ALLOWED/);
});
await check("barn search finds things for the team and nothing for anybody else", async () => {
  const w = await ranch();
  eq((await call(w.S, "select kind from horsegpt.barn_find($1, 'east')", [w.barn])).map((r) => r.kind), ["area"], "the team");
  eq((await call(w.S, "select kind from horsegpt.barn_find($1, 'dash')", [w.barn])).map((r) => r.kind), ["horse"], "a horse");
  for (const who of [w.C, w.X]) eq((await call(who, "select 1 from horsegpt.barn_find($1, 'east')", [w.barn])).length, 0, "somebody else");
});
await check("putting two copies of a horse together takes its barn records along, and taking it apart puts them back", async () => {
  const w = await ranch();
  const own = async (name) => { const id = await add(w.O, "animals", { name }); await call(w.O, "update horsegpt.animals set farm_id = $2 where id = $1", [id, w.barn]); return id; };
  const [kept, copy, other] = [await own("Sample Echo"), await own("Sample Echo"), await own("Sample Flint")];
  await add(w.O, "barn_horse_cards", { barn_id: w.barn, animal_id: copy, board_note: "Bites" });
  await add(w.O, "barn_horse_jobs", { barn_id: w.barn, animal_id: copy, duty_key: "ride", user_id: w.S.id });
  const [a, b] = [copy, other].sort();
  await add(w.O, "barn_keep_apart", { barn_id: w.barn, animal_a: a, animal_b: b, reason: "Kicks" });
  await add(w.O, "turnout_groups", { barn_id: w.barn, name: "Morning", animal_ids: [copy, other] });
  const merge = (await call(w.O, "select horsegpt.horse_merge($1, $2) r", [kept, copy]))[0].r;
  const at = async (id) => [
    ...(await call(w.O, "select 1 from horsegpt.barn_horse_cards where animal_id = $1", [id])), ...(await call(w.O, "select 1 from horsegpt.barn_horse_jobs where animal_id = $1", [id])),
    ...(await call(w.O, "select 1 from horsegpt.barn_keep_apart where $1 in (animal_a, animal_b) and $2 in (animal_a, animal_b)", [id, other])),
    ...(await call(w.O, "select 1 from horsegpt.turnout_groups where $1 = any (animal_ids)", [id]))].length;
  eq([await at(kept), await at(copy)], [4, 0], "after putting them together");
  eq((await call(w.O, "select horsegpt.horse_unmerge($1) n", [merge.id]))[0].n, 4, "how many went back");
  eq([await at(kept), await at(copy)], [0, 4], "after taking them apart");
});
await check("a copy that was kept apart from the kept horse, or has a barn charge, is handled safely", async () => {
  const w = await ranch();
  const own = async (name) => { const id = await add(w.O, "animals", { name }); await call(w.O, "update horsegpt.animals set farm_id = $2 where id = $1", [id, w.barn]); return id; };
  const [kept, copy] = [await own("Sample Echo"), await own("Sample Echo")];
  const [a, b] = [kept, copy].sort();
  await add(w.O, "barn_keep_apart", { barn_id: w.barn, animal_a: a, animal_b: b });
  const r = (await call(w.O, "select horsegpt.horse_merge($1, $2) r", [kept, copy]))[0].r;
  eq([r.moved, r.left], [0, 1], "a horse was paired with itself");
  await call(w.O, "select horsegpt.horse_unmerge($1)", [r.id]);
  await add(w.O, "barn_charges", { barn_id: w.barn, client_user_id: w.C.id, animal_id: copy, description: "Extra hay", cents: 500 });
  await as("authenticated", w.O.id);
  await mustFail("select horsegpt.horse_merge($1, $2)", [kept, copy], /HG_BUSY: barn_charges/);
});
await finish();
