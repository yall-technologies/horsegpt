// Cattle and stock: records put back after an undo, sale prices put right, and what a hand may see or take back (migrations 20261226070100 to 070400).
// Usage: DATABASE_URL=postgres://... node supabase/test/rls_stock_back.mjs
import { asOwner, check, db, finish, mustFail } from "./harness/rls-harness.mjs";
import { member } from "./harness/screen_gaps-helpers.mjs";
import { count, hand, must, one, ranch, ref, rows, save, signIn } from "./harness/stock-helpers.mjs";

const run = (sql, params) => db.query(`select horsegpt.${sql}`, params);
const undo = async (batch) => (await one(`select horsegpt.stock_undo($1) n`, [batch])).n;
const animal = (id) => one(`select weight_lb lb, status, status_label label, for_sale from horsegpt.stock_animals where id = $1`, [id]);
const status = (id, to) => run(`stock_status_set($1, $2, null, null, null)`, [[id], to]);
const money = async (id) => (await rows(`select cents::int c from horsegpt.stock_costs where stock_id = $1 and money_in`, [id])).map((x) => x.c).join();
async function weigh(id, lb, days = 0) { const batch = ref(); await run(`stock_weight_add($1, current_date + $2::int, $3)`, [JSON.stringify([{ id, lb }]), days, batch]); return batch; }
/** Care given some days ago, due again in some days. */
async function care(ids, given, due, more = {}) {
  const batch = ref();
  await run(`stock_care_add($1, null, $2::jsonb || jsonb_build_object('given_on', (current_date + $3::int)::text, 'next_due_on', (current_date + $4::int)::text), $5)`, [ids, { kind: "Vaccine", ...more }, given, due, batch]);
  return batch;
}
const waiting = async () => (await rows(`select (next_due_on - current_date) d from horsegpt.stock_care_due(400) order by next_due_on, tag`)).map((x) => x.d).join();
const reminders = async () => (await rows(`select (starts_at at time zone tz)::date - current_date d from horsegpt.calendar_events where source_table = 'stock_care' and status = 'open' order by 1`)).map((x) => x.d).join();

await check("taking a weight off puts back what the animal showed before, typed or weighed", async () => {
  await ranch(); const a = await save({ weight_lb: 900 }); const lb = async () => (await animal(a)).lb;
  const first = await weigh(a, 950); await undo(first); must((await lb()) === 900, "typed one back");
  const [one1, two] = [await weigh(a, 950), await weigh(a, 980)];
  await undo(one1); must((await lb()) === 980, "the newer one stays"); await undo(two); must((await lb()) === 900, "then the typed one");
  const three = await weigh(a, 950); const tag = (await one(`select tag from horsegpt.stock_animals where id = $1`, [a])).tag;
  await save({ tag, weight_lb: 940 }, a); await weigh(a, 700, -30); must((await lb()) === 940, "an older day doesn't take the place of what was typed since");
  await undo(three); must((await lb()) === 940, "typed since, left alone");
});
await check("taking care back opens the older care and its reminder again", async () => {
  const r = await ranch(); await care([r.a, r.b], -30, 5); const newer = await care([r.a, r.b], 0, 60);
  must((await waiting()) === "60,60" && (await reminders()) === "60", "the newer one waits");
  await undo(newer); must((await waiting()) === "5,5" && (await reminders()) === "5", `older back: ${await waiting()} / ${await reminders()}`);
  const mid = await care([r.a], -10, 20), last = await care([r.a], 0, 60);
  await undo(mid); must((await waiting()) === "5,60", "the last one still stands for it");
  await undo(last); must((await waiting()) === "5,5" && (await reminders()) === "5", "back to the first");
  await care([r.a, r.b], 0, 60); const id = (await one(`select id from horsegpt.stock_care where stock_id = $1 and given_on = current_date`, [r.a])).id;
  await run(`stock_line_remove('care', $1)`, [id]); must((await waiting()) === "5,60" && (await reminders()) === "5,60", "one line off one animal");
});
await check("an older shot written down late doesn't ask for care that was given since", async () => {
  const r = await ranch(); const now = await care([r.a], 0, 60); await care([r.a], -90, 1);
  must((await waiting()) === "60" && (await reminders()) === "60", "one reminder"); await undo(now); must((await waiting()) === "1", "it counts once the newer one is gone");
});
await check("a reminder a person ticked off stays ticked off", async () => {
  const r = await ranch(); await care([r.a], -30, 5); await db.query(`update horsegpt.calendar_events set status = 'done', done_at = now() - interval '1 hour' where source_table = 'stock_care'`);
  await undo(await care([r.a], 0, 60)); must((await waiting()) === "" && (await reminders()) === "", "still done");
});
await check("care reminders are read only by those who may see health, whoever wrote the care down", async () => {
  const r = await ranch(); const [plain, vet] = [await hand(r.at, { health: false }), await hand(r.at)];
  await signIn(plain); const mine = await care([r.a], 0, 5, { product: "Sample drug" });
  must((await count("calendar_events")) + (await count("stock_care")) === 0, "nothing for a hand without the health right");
  await signIn(vet); must((await reminders()) === "5", "the vet hand's calendar");
  await signIn(r.owner); must((await reminders()) === "5" && (await one(`select barn_id b, area_code a from horsegpt.calendar_events`)).b === r.at, "the owner's calendar");
  await care([r.b, r.own], 0, 9); must((await reminders()) === "5,9,9", "one for the barn and one for the private animal");
  await signIn(vet); must((await reminders()) === "5,9", "the private one isn't theirs");
  await signIn(plain); must((await undo(mine)) === 1, "their own to take back"); await signIn(r.owner); must((await reminders()) === "9,9", "gone from the calendar");
});
await check("a price given again takes the place of the old one, and an animal no longer sold keeps no sale", async () => {
  const r = await ranch(); const sold = (cents, ids = [r.a]) => run(`stock_sold($1, current_date, $2, 'Sample Buyer', $3)`, [ids, cents, ref()]);
  await sold(90000, [r.a, r.b]); await sold(85000); must((await money(r.a)) === "85000" && (await money(r.b)) === "45000", "put right for one");
  await sold(null); must((await money(r.a)) === "85000", "no price leaves it");
  const line = (await one(`select id from horsegpt.stock_costs where stock_id = $1`, [r.b])).id; const edits = await hand(r.at, { edit: true });
  await signIn(edits); await run(`stock_line_remove('sale', $1)`, [line]); await signIn(r.owner); must((await money(r.b)) === "45000", "not without the money right");
  await run(`stock_line_remove('sale', $1)`, [line]); must((await money(r.b)) === "", "taken off");
  await status(r.a, "active"); must((await money(r.a)) === "", "back in use, no sale");
});
const adFor = async (ids) => (await one(`select horsegpt.stock_ad_make($1, null, '{"title":"Sample steers","price_cents":"100000"}') id`, [ids])).id;
const setAd = (id, to) => db.query(`update horsegpt.listings set status = $2 where id = $1`, [id, to]);
await check("a sold ad pays only for the animals still here, and reopened puts each back as it was", async () => {
  const r = await ranch(); await run(`stock_status_set($1, 'resting', 'Sore foot', null, null)`, [[r.b]]); const id = await adFor([r.a, r.b, r.own]);
  await status(r.own, "died"); await setAd(id, "sold");
  must((await money(r.own)) === "" && (await money(r.a)) === "50000" && (await money(r.b)) === "50000", "two shares");
  await setAd(id, "withdrawn"); await setAd(id, "draft"); const [a, b, own] = [await animal(r.a), await animal(r.b), await animal(r.own)];
  must(a.status === "active" && b.status === "resting" && b.label === "Sore foot" && own.status === "died", JSON.stringify([a, b, own]));
  must(a.for_sale && b.for_sale && !own.for_sale && (await count("stock_costs")) === 0, "for sale again, no money");
});
await check("an animal sold on its own keeps its own price when the ad sells", async () => {
  const r = await ranch(); const id = await adFor([r.a, r.b]); await run(`stock_sold($1, current_date, 70000, null, $2)`, [[r.a], ref()]);
  await setAd(id, "sold"); must((await money(r.a)) === "70000" && (await money(r.b)) === "100000", "each its own");
  await setAd(id, "draft"); must((await money(r.a)) === "70000" && (await animal(r.a)).status === "sold", "the other sale stands");
});
await check("marking an animal sold by hand asks first while medicine is still in it", async () => {
  const r = await ranch(); await care([r.a], 0, 60, { hold_days: 20 });
  await mustFail(`select horsegpt.stock_status_set($1, 'sold', null, null, null)`, [[r.a, r.b]], /HG_ON_HOLD: 1/);
  await mustFail(`select horsegpt.stock_sold($1, current_date, 100, null, $2)`, [[r.a], ref()], /HG_ON_HOLD: 1/);
  const plain = await hand(r.at, { edit: true, health: false }); await signIn(plain); await status(r.b, "sold");
  await signIn(r.owner); await run(`stock_status_set($1, 'sold', null, null, null, true)`, [[r.a]]); await status(r.a, "sold"); must((await animal(r.a)).status === "sold", "the owner decides once");
});
await check("a hand taken off the team can't take back what they logged, and the barn loses an owner's stock when the owner leaves", async () => {
  const r = await ranch(); const [h, boards] = [await hand(r.at), await hand(r.at)]; await signIn(h); const batch = ref();
  await run(`stock_use_add($1, null, jsonb_build_object('used_on', current_date::text, 'runs', 3), $2)`, [[r.a], batch]); const line = (await one(`select id from horsegpt.stock_use_log`)).id;
  const w = await weigh(r.a, 600); await signIn(boards); const theirs = await save({}); await save({ barn_id: r.at }, theirs);
  await signIn(r.owner); must((await count("stock_animals where id = $1", [theirs])) === 1, "the barn sees it while they are on the team");
  await asOwner(); await db.query(`update horsegpt.barn_members set removed_at = now() where user_id = any ($1)`, [[h, boards]]);
  await signIn(h); must((await undo(batch)) + (await undo(w)) === 0, "nothing back"); must(!(await one(`select horsegpt.stock_line_remove('use', $1) ok`, [line])).ok, "nor one line");
  await signIn(r.owner); must((await count("stock_animals where id = $1", [theirs])) === 0, "not any more"); await signIn(boards); must((await count("stock_animals")) === 1, "still theirs");
});
await check("a deleted inspection takes its papers along", async () => {
  const r = await ranch(); const id = (await one(`select horsegpt.brand_inspection_save(null, '{"inspected_on":"2026-12-01"}', $1, '{}') id`, [[r.a]])).id;
  for (const of of [id, ref()]) await db.query(`insert into horsegpt.record_files (source_kind, source_id, file_path) values ('other', $1, $2)`, [of, `${r.owner}/brands/sample.pdf`]);
  await run(`brand_inspection_remove($1)`, [id]); must((await count("record_files")) === 1, "its own paper only");
});
await finish();
