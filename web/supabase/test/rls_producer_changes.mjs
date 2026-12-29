// Producer office: what happens to placings and pay when something changes after a class was worked out (20261226203100 to 203300).
// Usage: DATABASE_URL=postgres://... node supabase/test/rls_producer_changes.mjs
import { randomUUID } from "node:crypto";
import { asOwner, check, db, finish, mustFail } from "./harness/rls-harness.mjs";
import { member } from "./harness/screen_gaps-helpers.mjs";
import { must, one, rows, signIn } from "./harness/events-helpers.mjs";
import { crowd, enterAll, fact, finalize, office, purse, ruleId, runAll, setEntry, staff, sum, won } from "./harness/producer-helpers.mjs";

const byRule = async (more = {}) => office({ payout_by: "rule", payout_rule_id: await ruleId("house"), payback_pct: null, division_count: 1, ...more });
/** A one-division class of n riders, run in order and worked out: the first rider wins the whole purse. */
const ran = async (n = 3, more = {}) => {
  const s = await byRule(more);
  const ids = await enterAll(s, s.cls, crowd(n));
  await runAll(ids, ids.map((_, i) => 15 + i / 10));
  await finalize(s.cls);
  return { ...s, ids };
};
const due = async (s) => (await rows(`select * from horsegpt.payouts_due($1)`, [s.event])).map((d) => ({ name: d.payee_name, key: d.payee_key, won: Number(d.won_cents), paid: Number(d.paid_cents), due: Number(d.due_cents) }));
const owed = async (s, name) => (await due(s)).find((d) => d.name === name);
const resultOf = async (cls, name) => (await one(`select id from horsegpt.results where class_id = $1 and rider_name = $2 and status in ('unofficial', 'official', 'corrected')`, [cls, name])).id;
const correct = async (cls, name, changes) => db.query(`select horsegpt.result_correct($1, $2)`, [await resultOf(cls, name), JSON.stringify(changes)]);
const stale = async (cls) => (await one(`select needs_rework r from horsegpt.classes where id = $1`, [cls])).r;
const pay = (s, d, cents = d.due) => [`select horsegpt.payout_pay($1, $2, $3, 'cash')`, [s.event, d.key, cents]];
const DQ = { no_time_code: "DQ", time_seconds: null, time_text: "DQ", place: null };
const addPot = async (s, ids, p = { as: "sidepot", fee_cents: 1000 }) => {
  const { id } = await one(`select horsegpt.class_add_round($1, $2) id`, [s.cls, JSON.stringify(p)]);
  await db.query(`select horsegpt.class_ride_enter($1, $2)`, [id, ids]);
  return id;
};

await check("fewer divisions: the old ones go, and what is paid is the purse, by rule and by hand", async () => {
  for (const [from, to] of [[5, 3], [4, 1]]) {
    const s = await byRule({ division_count: from });
    const ids = await enterAll(s, s.cls, crowd(10));
    await runAll(ids, ids.map((_, i) => 15 + i / 4));
    await finalize(s.cls);
    must(!(await stale(s.cls)), "worked out");
    await db.query(`update horsegpt.classes set division_count = $2 where id = $1`, [s.cls, to]);
    must(await stale(s.cls), "the class says it changed");
    await finalize(s.cls);
    must(!(await stale(s.cls)) && sum(await won(s.cls)) === await purse(s.cls), `${from} to ${to}: ${sum(await won(s.cls))} of ${await purse(s.cls)}`);
    must((await rows(`select 1 from horsegpt.class_divisions where class_id = $1`, [s.cls])).length === to, "only the divisions it has");
  }
  const s = await office({ division_count: 5, payout_by: "hand", unfilled: "even" });
  const ids = await enterAll(s, s.cls, crowd(5));
  await runAll(ids, [15, 15.5, 16, 16.5, 17]);
  const put = async (cents) => { for (const [i, c] of cents.entries()) await db.query(`insert into horsegpt.class_divisions (class_id, division, sort, purse_cents, payout_pcts) values ($1, $2, $3, $4, '{100}') on conflict (class_id, division) do update set purse_cents = excluded.purse_cents`, [s.cls, `${i + 1}D`, i + 1, c]); };
  await put([7500, 6250, 5000, 3750, 2500]); await finalize(s.cls);
  await db.query(`update horsegpt.classes set division_count = 3 where id = $1`, [s.cls]);
  await put([12500, 7500, 5000]); await finalize(s.cls);
  must(sum(await won(s.cls)) === 25000, `by hand: ${sum(await won(s.cls))}`);
});
await check("an owner share taken off is owed nothing, at once and after working out again, and its typed name is kept", async () => {
  const s = await byRule();
  await db.query(`select horsegpt.class_payees_save($1, '{"owner":30}')`, [s.cls]);
  const ids = await enterAll(s, s.cls, crowd(2));
  await runAll(ids, [15, 15.1]); await finalize(s.cls);
  const p = await one(`select rp.id from horsegpt.result_payouts rp join horsegpt.results r on r.id = rp.result_id where r.class_id = $1 and rp.payee_role = 'owner'`, [s.cls]);
  await db.query(`select horsegpt.payout_name_save($1, 'Sample Owner')`, [p.id]);
  must((await owed(s, "Sample Owner")).due === 3000 && (await owed(s, "Sample Rider 1")).due === 7000, JSON.stringify(await due(s)));
  await db.query(`select horsegpt.class_payees_save($1, '{}')`, [s.cls]);
  for (let i = 0; i < 2; i++) {
    const d = await due(s);
    must(d.length === 1 && d[0].due === 10000, JSON.stringify(d));
    await finalize(s.cls);
  }
  await db.query(`select horsegpt.class_payees_save($1, '{"owner":30}')`, [s.cls]);
  must((await owed(s, "Sample Owner"))?.due === 3000, "back with the same name");
});
await check("a disqualified winner is owed nothing at once, nobody is paid until it is worked out again, then the next rider is", async () => {
  const s = await ran();
  await correct(s.cls, "Sample Rider 1", DQ);
  must(!(await due(s)).some((d) => d.due > 0) && await stale(s.cls), JSON.stringify(await due(s)));
  await finalize(s.cls);
  const d = await due(s);
  must(d.length === 1 && d[0].name === "Sample Rider 2" && d[0].due === 15000, JSON.stringify(d));
});
await check("a changed time blocks paying that class until it is worked out again", async () => {
  const s = await ran();
  await correct(s.cls, "Sample Rider 3", { time_seconds: 14.9, time_text: "14.900" });
  await mustFail(...pay(s, await owed(s, "Sample Rider 1")), /HG_REWORK/);
  await finalize(s.cls);
  must((await owed(s, "Sample Rider 3")).due === 15000 && !(await owed(s, "Sample Rider 1")), JSON.stringify(await due(s)));
  await db.query(...pay(s, await owed(s, "Sample Rider 3")));
});
await check("money moved by hand moves in the pay list, with the owner's share of the new amount", async () => {
  const s = await byRule();
  await db.query(`select horsegpt.class_payees_save($1, '{"owner":30}')`, [s.cls]);
  const ids = await enterAll(s, s.cls, crowd(2));
  await runAll(ids, [15, 15.1]); await finalize(s.cls);
  await correct(s.cls, "Sample Rider 1", { money_cents: 5000 }); await correct(s.cls, "Sample Rider 2", { money_cents: 5000 });
  const p = await rows(`select r.rider_name, rp.payee_role, rp.amount_cents::int cents from horsegpt.result_payouts rp join horsegpt.results r on r.id = rp.result_id where r.class_id = $1 and r.status = 'corrected' order by 1, 2`, [s.cls]);
  must(p.map((x) => x.cents).join() === "1500,3500,1500,3500", JSON.stringify(p));
  must(!(await stale(s.cls)), "a money fix stands as typed");
});
await check("shares that came in a results file are kept when that result is fixed", async () => {
  const s = await ran(1);
  const { id } = await one(`select id from horsegpt.results where class_id = $1`, [s.cls]);
  await asOwner();
  const up = await one(`insert into horsegpt.result_uploads (event_id, uploaded_by) values ($1, $2) returning id`, [s.event, s.owner]);
  await fact(`update horsegpt.results set upload_id = $2 where id = $1`, [id, up.id]);
  await fact(`update horsegpt.result_payouts set payee_role = 'owner', payee_name = 'Sample Owner' where result_id = $1`, [id]);
  await signIn(s.owner);
  await correct(s.cls, "Sample Rider 1", { horse_name: "Sample Horse Two" });
  const d = await due(s);
  must(d.length === 1 && d[0].name === "Sample Owner" && d[0].due === 5000, JSON.stringify(d));
});
await check("a spelling fix follows the rider through the whole show, with what they were already paid", async () => {
  const s = await ran();
  const pot = await addPot(s, s.ids); await finalize(pot);
  const w = await owed(s, "Sample Rider 1");
  await db.query(...pay(s, w));
  await correct(s.cls, "Sample Rider 1", { rider_name: "Sample Right", same_rider: true });
  let d = await due(s);
  must(d.length === 1 && d[0].name === "Sample Right" && d[0].paid === w.due && d[0].due === 0, JSON.stringify(d));
  await finalize(s.cls); await finalize(pot);
  d = await due(s);
  must(d.length === 1 && d[0].name === "Sample Right" && d[0].due === 0 && sum(await won(pot)) === await purse(pot), JSON.stringify(d));
  must((await won(pot)).length === 3, "nobody is in the pot twice");
});
await check("someone else rode: the money is theirs, what the first one was handed stays with the first one, and the page link goes", async () => {
  const s = await ran();
  await db.query(...pay(s, await owed(s, "Sample Rider 1")));
  await correct(s.cls, "Sample Rider 1", { rider_name: "Sample Other", same_rider: false });
  must((await owed(s, "Sample Other")).due === 15000 && (await owed(s, "Sample Rider 1")).due === -15000, JSON.stringify(await due(s)));
});
await check("a rider with a page keeps it through a spelling fix, and loses it when someone else rode", async () => {
  const s = await byRule(); const ids = await enterAll(s, s.cls, crowd(1));
  const rider = await member(); await asOwner();
  const p = (await one(`insert into horsegpt.profiles (owner_id, kind, slug, name) values ($1, 'rider', $2, 'Sample Page') returning id`, [rider, `r-${randomUUID().slice(0, 8)}`])).id;
  await setEntry(ids[0], { rider_profile_id: p }); await signIn(s.owner);
  await runAll(ids, [15]); await finalize(s.cls);
  await correct(s.cls, "Sample Rider 1", { rider_name: "Sample Right", same_rider: true });
  must((await due(s))[0].key === p, "same page");
  await correct(s.cls, "Sample Right", { rider_name: "Sample Other", same_rider: false });
  must((await due(s))[0].key === "sample other", JSON.stringify(await due(s)));
});
await check("a scratched entry with a run can't place, be paid or be scored, and its run comes back if the entry does", async () => {
  const s = await ran();
  await db.query(`select horsegpt.entry_scratch($1, 'Sample reason')`, [s.ids[0]]);
  must(!(await due(s)).some((d) => d.due > 0) && await stale(s.cls), JSON.stringify(await due(s)));
  await mustFail(`select horsegpt.office_save_run($1, 14.0)`, [s.ids[0]], /HG_SCRATCHED/);
  await finalize(s.cls);
  let r = await won(s.cls);
  must(r.length === 2 && r[0].rider_name === "Sample Rider 2" && r[0].place === 1 && r[0].cents === 10000, JSON.stringify(r));
  await db.query(`update horsegpt.entries set status = 'entered' where id = $1`, [s.ids[0]]);
  must(await stale(s.cls), "put back, so work it out again");
  await finalize(s.cls); r = await won(s.cls);
  must(r.length === 3 && r[0].rider_name === "Sample Rider 1" && r[0].cents === 15000, JSON.stringify(r));
});
await check("a judge can't score a scratched entry", async () => {
  const s = await byRule({ judges: 1 }); const [id] = await enterAll(s, s.cls, crowd(1));
  await db.query(`select horsegpt.entry_scratch($1, null)`, [id]);
  await mustFail(`select horsegpt.judge_score_save($1, 1, 70)`, [id], /HG_SCRATCHED/);
});
await check("a rider taken out of a side pot gives up its place and money", async () => {
  const s = await ran(); const pot = await addPot(s, s.ids);
  await finalize(pot);
  const e = await one(`select id from horsegpt.entries where class_id = $1 and rider_name = 'Sample Rider 1'`, [pot]);
  await db.query(`select horsegpt.entry_scratch($1, null)`, [e.id]);
  must(await stale(pot) && !(await stale(s.cls)), "only the pot changed");
  await finalize(pot);
  const r = await won(pot);
  must(r.length === 2 && r[0].rider_name === "Sample Rider 2" && sum(r) === 2000 && r[0].cents === 2000, JSON.stringify(r));
  must((await won(s.cls))[0].cents === 15000, "the first class is as it was");
});
await check("scratched from the first class: the pots and averages on it say so and drop the run", async () => {
  const s = await byRule(); const ids = await enterAll(s, s.cls, crowd(3));
  const go2 = (await one(`select horsegpt.class_add_round($1, '{"as":"next_go","share_pct":30}') id`, [s.cls])).id;
  const avg = (await one(`select horsegpt.class_add_round($1, '{"as":"average","share_pct":40}') id`, [s.cls])).id;
  const pot = await addPot(s, ids);
  await runAll(ids, [15, 15.1, 15.2]);
  await runAll((await rows(`select id from horsegpt.entries where class_id = $1 order by rider_name`, [go2])).map((r) => r.id), [15, 15.1, 15.2]);
  for (const c of [s.cls, go2, avg, pot]) await finalize(c);
  await db.query(`select horsegpt.entry_scratch($1, null)`, [ids[0]]);
  for (const c of [s.cls, go2, avg, pot]) must(await stale(c), "says it changed");
  for (const c of [s.cls, avg, pot]) { await finalize(c); must((await won(c))[0].rider_name === "Sample Rider 2" && (await won(c)).length === 2, JSON.stringify(await won(c))); }
});
await check("a side pot finds its runs even when the horse's name was changed in only one of the two", async () => {
  const s = await byRule(); const ids = await enterAll(s, s.cls, crowd(2)); const pot = await addPot(s, ids);
  await setEntry(ids[0], { horse_name: "Sample Horse One" }); await signIn(s.owner);
  await runAll(ids, [15, 15.1]); await finalize(pot);
  must((await won(pot)).length === 2 && (await won(pot))[0].rider_name === "Sample Rider 1", JSON.stringify(await won(pot)));
});
await check("once an entry has run, only the show office can scratch it", async () => {
  const s = await byRule(); const ids = await enterAll(s, s.cls, crowd(2)); const rider = await member();
  await setEntry(ids[0], { entrant_id: rider }); await setEntry(ids[1], { entrant_id: rider });
  await signIn(s.owner); await runAll([ids[0]], [15]);
  const gate = await staff(s, "gate");
  await signIn(gate); await mustFail(`select horsegpt.entry_scratch($1, null)`, [ids[0]], /HG_RAN/);
  await signIn(rider);
  await mustFail(`update horsegpt.entries set status = 'scratched' where id = $1`, [ids[0]], /HG_RAN|HG_OFFICE_ONLY/);
  await db.query(`update horsegpt.entries set status = 'scratched' where id = $1`, [ids[1]]);
  must((await one(`select status from horsegpt.entries where id = $1`, [ids[1]])).status === "scratched", "an entry that hasn't run can still be scratched by its rider");
});
await check("the show office can't wave the warning away; working it out again does", async () => {
  const s = await ran(); await correct(s.cls, "Sample Rider 1", DQ);
  await db.query(`update horsegpt.classes set needs_rework = false where id = $1`, [s.cls]);
  must(await stale(s.cls), "still says it changed");
  await finalize(s.cls); must(!(await stale(s.cls)), "cleared");
});
await check("a refund is not money still to collect", async () => {
  const s = await byRule(); const ids = await enterAll(s, s.cls, crowd(3));
  for (const [k, a] of [["cash_in", 15000], ["refund", -5000]]) await db.query(`insert into horsegpt.office_ledger (event_id, kind, amount_cents, device_id) values ($1, $2, $3, 'web')`, [s.event, k, a]);
  await db.query(`select horsegpt.entry_scratch($1, null)`, [ids[0]]);
  const line = async (l) => Number((await one(`select amount_cents c from horsegpt.event_settlement($1) where line = $2`, [s.event, l])).c);
  must(await line("left_to_collect") === 0 && await line("in_hand") === 10000, `${await line("left_to_collect")}`);
});
await check("a class can still be deleted with its rounds and pots", async () => {
  const s = await ran(2); const pot = await addPot(s, s.ids); await finalize(pot);
  await db.query(`delete from horsegpt.classes where id = $1`, [s.cls]);
  must(!(await rows(`select 1 from horsegpt.classes where id = $1`, [pot])).length, "both are gone");
});
await finish();
