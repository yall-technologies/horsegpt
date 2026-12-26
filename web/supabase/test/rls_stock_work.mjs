// Cattle and stock: logs for one or a whole herd, care and its reminders, weights, births, head checks, costs and undo (migration 20261226070200).
// Usage: DATABASE_URL=postgres://... node supabase/test/rls_stock_work.mjs
import { asOwner, check, db, finish, mustFail } from "./harness/rls-harness.mjs";
import { event, member } from "./harness/screen_gaps-helpers.mjs";
import { count, hand, herd, must, one, ranch, ref, rows, save, setting, signIn } from "./harness/stock-helpers.mjs";

const day = async (n) => (await one(`select (current_date + $1::int)::text d`, [n])).d;
const care = (ids, h, body, batch = ref()) => [`select horsegpt.stock_care_add($1, $2, $3, $4) n`, [ids, h, body, batch]];
await check("one tap logs a run for the whole herd once, at an event, and only for stock in use", async () => {
  const r = await ranch(); const producer = await member(); const ev = await event(producer);
  await signIn(r.owner);
  const h = await herd({ barn_id: r.at }, [r.a, r.b, r.own]); const batch = ref();
  await db.query(`select horsegpt.stock_status_set($1, 'sold', null, null, null)`, [[r.own]]);
  const add = async () => (await one(`select horsegpt.stock_use_add('{}', $1, $2, $3) n`, [h, { used_on: await day(0), runs: 3, what: "Team roping", event_id: ev.event }, batch])).n;
  must((await add()) === 2, "two in use"); must((await add()) === 0, "sent again, saved once");
  const u = await one(`select event_name, herd_id, logged_by from horsegpt.stock_use_log limit 1`);
  must(u.event_name === "Sample Jackpot" && u.herd_id === h && u.logged_by === r.owner, JSON.stringify(u));
  await mustFail(`select horsegpt.stock_use_add($1, null, $2, $3)`, [[r.a], { used_on: await day(9), runs: 1 }, ref()], /HG_BAD_DAY/);
  must((await one(`select horsegpt.stock_undo($1) n`, [batch])).n === 2, "taken back");
});
await check("a hand logs for the barn's stock, never for a private animal, and can take back their own", async () => {
  const r = await ranch(); const team = await hand(r.at); const other = await hand(r.at); const stranger = await member(); const batch = ref();
  await signIn(team);
  must((await one(`select horsegpt.stock_use_add($1, null, $2, $3) n`, [[r.a, r.own], { used_on: await day(0), runs: 1 }, batch])).n === 1, "the private one is left out");
  await signIn(other);
  must((await one(`select horsegpt.stock_undo($1) n`, [batch])).n === 0, "not another hand's");
  await signIn(stranger);
  await mustFail(`select horsegpt.stock_use_add($1, null, $2, $3)`, [[r.a], { used_on: await day(0), runs: 1 }, ref()], /HG_NO_STOCK/);
  must((await one(`select horsegpt.stock_undo($1) n`, [batch])).n === 0, "not a stranger's");
  await signIn(team);
  must((await one(`select horsegpt.stock_undo($1) n`, [batch])).n === 1, "their own");
});
await check("care puts one line on the calendar for the herd, and logging it again closes the old one", async () => {
  const r = await ranch(); const h = await herd({ name: "Ropers", barn_id: r.at }, [r.a, r.b]);
  must((await one(...care([], h, { kind: "Shots", product: "Sample 7-way", given_on: await day(-30), next_due_on: await day(5), hold_days: 40 }))).n === 2, "two");
  const e = await rows(`select id, title, status, barn_id, all_day from horsegpt.calendar_events where source_table = 'stock_care'`);
  must(e.length === 1 && e[0].title === "Shots: Ropers, 2 head" && e[0].barn_id === r.at && e[0].all_day, JSON.stringify(e));
  must((await rows(`select * from horsegpt.stock_care_due(14)`)).length === 2 && (await rows(`select * from horsegpt.stock_care_due(1)`)).length === 0, "due within the days");
  must((await one(`select (hold_until - given_on) d from horsegpt.stock_care limit 1`)).d === 40, "hold");
  await db.query(...care([r.a], null, { kind: "shots", given_on: await day(0) }));
  must((await one(`select status from horsegpt.calendar_events where id = $1`, [e[0].id])).status === "open", "one animal still waits");
  await db.query(...care([r.b], null, { kind: "Shots", given_on: await day(0) }));
  must((await one(`select status from horsegpt.calendar_events where id = $1`, [e[0].id])).status === "done", "all done");
});
await check("a reminder ticked off on Today is off the due list, and taking care back takes its reminder off", async () => {
  const r = await ranch(); const batch = ref();
  await db.query(...care([r.a], null, { kind: "Worming", given_on: await day(0), next_due_on: await day(3) }, batch));
  await db.query(`update horsegpt.calendar_events set status = 'done' where source_table = 'stock_care'`);
  must((await rows(`select * from horsegpt.stock_care_due(14)`)).length === 0, "ticked");
  await db.query(`update horsegpt.calendar_events set status = 'open' where source_table = 'stock_care'`);
  const edits = await hand(r.at, { edit: true }); await signIn(edits);
  await mustFail(`select horsegpt.stock_delete($1)`, [r.a], /HG_NOT_FOUND/); await signIn(r.owner);
  must((await one(`select horsegpt.stock_undo($1) n`, [batch])).n === 1, "back");
  must((await one(`select status from horsegpt.calendar_events where source_table = 'stock_care'`)).status === "cancelled", "off");
  await db.query(...care([r.b], null, { kind: "Shots", given_on: await day(0), next_due_on: await day(3) }));
  await db.query(`select horsegpt.stock_delete($1)`, [r.b]);
  must((await count(`calendar_events where status = 'open'`)) === 0, "a deleted animal leaves no reminder");
});
await check("health is read only by those the barn lets see health", async () => {
  const r = await ranch(); const [vet, plain] = [await hand(r.at), await hand(r.at, { health: false })];
  await signIn(r.owner);
  await db.query(...care([r.a, r.own], null, { kind: "Vet", given_on: await day(0) }));
  await db.query(`select horsegpt.stock_note_add($1, current_date, 'Limping', $2)`, [[r.a], ref()]);
  await signIn(vet);
  must((await count("stock_care")) === 1 && (await count("stock_health_notes")) === 1, "the barn's animal only");
  await signIn(plain);
  must((await count("stock_care")) + (await count("stock_health_notes")) === 0, "none");
});
await check("saved care lists are the member's own and one name is one list", async () => {
  const r = await ranch(); const other = await member(); const steps = JSON.stringify([{ kind: "Shots" }]);
  await signIn(r.owner);
  await db.query(`select horsegpt.stock_care_list_save('Branding day', $1)`, [steps]);
  const id = (await one(`select horsegpt.stock_care_list_save('branding day', $1) id`, [steps])).id;
  must((await count("stock_care_lists")) === 1, "one");
  await signIn(other);
  must((await count("stock_care_lists")) === 0, "not theirs");
  await db.query(`select horsegpt.stock_care_list_remove($1)`, [id]);
  await signIn(r.owner);
  must((await count("stock_care_lists")) === 1, "still there");
});
await check("the newest weight shows on the animal, and taking it off puts the older one back", async () => {
  const r = await ranch(); const w = (lb, n) => [`select horsegpt.stock_weight_add($1, current_date + $2::int, $3) n`, [JSON.stringify([{ id: r.a, lb, score: 5.5 }]), n, ref()]];
  await db.query(...w(500, -20)); await db.query(...w(560, 0)); await db.query(...w(400, -40));
  const now = async () => (await one(`select weight_lb from horsegpt.stock_animals where id = $1`, [r.a])).weight_lb;
  must((await now()) === 560, "newest day wins");
  const id = (await one(`select id from horsegpt.stock_weights where weight_lb = 560`)).id;
  must((await one(`select horsegpt.stock_line_remove('weight', $1) ok`, [id])).ok && (await now()) === 500, "older one back");
  const stranger = await member(); await signIn(stranger);
  await mustFail(...w(1, 0), /HG_NO_STOCK/);
  const left = (await one(`select horsegpt.stock_line_remove('weight', $1) ok`, [id])).ok;
  must(!left, "nothing for a stranger");
});
await check("breeding works out the due day, and a birth adds the calf with both parents", async () => {
  const r = await ranch(); const bull = await save({ sex: "bull", barn_id: r.at });
  await db.query(`select horsegpt.stock_breeding_add($1, $2)`, [r.a, { step: "bred", on_date: await day(-283), sire_id: bull }]);
  must((await one(`select due_on = current_date ok from horsegpt.stock_breeding`)).ok, "283 days for cattle");
  await db.query(`select horsegpt.stock_breeding_add($1, $2)`, [r.a, { step: "birth", on_date: await day(0), calf_tag: "C1", calf_sex: "heifer", calf_weight: "70", ease: "easy" }]);
  const c = await one(`select dam_id, sire_id, barn_id, weight_lb, owner_id, born_on = current_date today from horsegpt.stock_animals where tag = 'C1'`);
  must(c.dam_id === r.a && c.sire_id === bull && c.barn_id === r.at && c.weight_lb === 70 && c.owner_id === r.owner && c.today, JSON.stringify(c));
  await mustFail(`select horsegpt.stock_breeding_add($1, $2)`, [r.a, { step: "bred", on_date: await day(0), sire_id: r.a }], /HG_BAD_PARENT/);
  const stranger = await member(); await signIn(stranger);
  await mustFail(`select horsegpt.stock_breeding_add($1, $2)`, [r.a, { step: "loss", on_date: await day(0) }], /HG_NOT_FOUND/);
  must((await count("stock_breeding")) === 0, "none seen");
});
await check("a head check says who was missing, writes a note for a problem, and saves once", async () => {
  const r = await ranch(); const h = await herd({ barn_id: r.at }, [r.a, r.b, r.own]); const team = await hand(r.at); const id = ref();
  await signIn(team);
  for (let i = 0; i < 2; i++) await db.query(`select horsegpt.stock_check_add($1, $2, $3, current_date, null, $4)`, [h, [], JSON.stringify([{ id: r.a, note: "Swollen eye" }]), id]);
  const c = await one(`select seen, missing, problems from horsegpt.stock_checks`);
  must(c.seen.join() === r.a && c.missing.join() === r.b && c.problems.join() === r.a, JSON.stringify(c));
  must((await rows(`select note from horsegpt.stock_health_notes`)).map((x) => x.note).join() === "Swollen eye", "one note");
  const stranger = await member(); await signIn(stranger);
  must((await count("stock_checks")) === 0, "none seen");
});
await check("a bill is one line in Money, the shares add up, and only those who may see money see it", async () => {
  const r = await ranch(); const h = await herd({ name: "Ropers", barn_id: r.at }, [r.a, r.b, r.own]); const batch = ref();
  const add = () => one(`select horsegpt.stock_cost_add('{}', $1, $2, $3) id`, [h, { kind: "Feed", cents: 10000, on_date: "2026-12-01", vendor: "Sample Feed" }, batch]);
  const id = (await add()).id; must((await add()).id === id, "sent again, saved once");
  must((await rows(`select cents from horsegpt.stock_costs order by cents desc`)).map((x) => x.cents).join() === "3334,3333,3333", "shares");
  must((await one(`select kind, amount_cents, notes from horsegpt.expenses`)).kind === "feed", "in Money");
  const [plain, money] = [await hand(r.at, { edit: true }), await hand(r.at, { money: true })];
  await signIn(plain);
  must((await count("stock_costs")) === 0, "not without the money right");
  await mustFail(`select horsegpt.stock_cost_add($1, null, '{"kind":"Feed","cents":5,"on_date":"2026-12-01"}', $2)`, [[r.a], ref()], /HG_NO_STOCK/);
  await signIn(money);
  must((await count("stock_costs")) === 2, "the barn's two");
  await mustFail(`select horsegpt.stock_cost_add($1, null, '{"kind":"Feed","cents":5,"on_date":"2026-12-01"}', $2)`, [[r.a, r.own], ref()], /HG_NOT_YOURS/);
  must((await one(`select horsegpt.stock_undo($1) n`, [batch])).n === 0, "not theirs to take back");
  await signIn(r.owner);
  await db.query(`select horsegpt.stock_undo($1)`, [batch]);
  must((await count("stock_costs")) + (await count("expenses")) === 0, "both gone");
});
await check("one tap never touches more than the Admin limit, and nobody writes the tables directly", async () => {
  const r = await ranch(); await setting("stock_batch_max", 1); await signIn(r.owner);
  await mustFail(`select horsegpt.stock_note_add($1, current_date, 'x', $2)`, [[r.a, r.b], ref()], /HG_TOO_MANY: 1/);
  for (const t of ["stock_care", "stock_weights", "stock_breeding", "stock_checks", "stock_costs", "stock_care_lists", "stock_herds", "stock_moves"]) await mustFail(`delete from horsegpt.${t}`, [], /permission denied/);
  await mustFail(`select horsegpt.stock_picked($1, null, 'edit')`, [[r.a]], /permission denied/);
  await asOwner();
});
await finish();
