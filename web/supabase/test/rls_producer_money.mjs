// Producer office money: payout rules, ties, empty divisions, rounds and pots, who else is paid, checks and the settlement (20261226010100, 010300).
// Usage: DATABASE_URL=postgres://... node supabase/test/rls_producer_money.mjs
import { randomUUID } from "node:crypto";
import { asOwner, check, db, finish, mustFail } from "./harness/rls-harness.mjs";
import { admin, member } from "./harness/screen_gaps-helpers.mjs";
import { must, one, rows, signIn } from "./harness/events-helpers.mjs";
import { crowd, enterAll, finalize, office, purse, ruleId, runAll, setClass, staff, sum, won } from "./harness/producer-helpers.mjs";

const byRule = async (key, more = {}) => office({ payout_by: "rule", payout_rule_id: await ruleId(key), payback_pct: null, ...more });

await check("every payout rule in the table adds up to 100 percent, for its divisions and for every row of places", async () => {
  await asOwner();
  const off = await rows(`select r.key, 'division ' || s.key what, (select sum(x::numeric) from jsonb_array_elements_text(s.value) x) total from horsegpt.payout_rules r, jsonb_each(r.division_splits) s
    union all select r.key, 'from ' || (p.value ->> 0), (select sum(x::numeric) from jsonb_array_elements_text(p.value -> 2) x) from horsegpt.payout_rules r, jsonb_array_elements(r.places) p`);
  must(off.length > 60, "the rules are there");
  const bad = off.filter((r) => Math.abs(Number(r.total) - 100) > 0.05);
  must(!bad.length, JSON.stringify(bad));
  const holes = await rows(`with p as (select r.key, (x.value ->> 0)::int lo, (x.value ->> 1)::int hi, lag((x.value ->> 1)::int) over (partition by r.key order by x.n) prev from horsegpt.payout_rules r, jsonb_array_elements(r.places) with ordinality x(value, n)) select * from p where lo <> coalesce(prev, 0) + 1`);
  must(!holes.length, `a number of entries no row covers: ${JSON.stringify(holes)}`);
});
await check("NBHA 4D pays 35, 30, 20 and 15 percent by division, and places by how many entered", async () => {
  const s = await byRule("nbha_4d", { division_count: 4, kind: "4d", added_money_cents: 100000 });
  await enterAll(s, s.cls, crowd(15)); // 13 to 20 entries: two places, 60 and 40
  const plan = await rows(`select division, purse_cents::int cents, pcts from horsegpt.class_payout_plan($1) order by sort`, [s.cls]);
  must(await purse(s.cls) === 175000, "15 x $50 and $1,000 added");
  must(JSON.stringify(plan.map((p) => p.cents)) === "[61250,52500,35000,26250]", JSON.stringify(plan));
  must(plan.every((p) => p.pcts.map(Number).join() === "60,40"), JSON.stringify(plan));
});
await check("half-second divisions, a no-time out of the money, and every cent of the purse paid", async () => {
  const s = await byRule("nbha_4d", { division_count: 4, kind: "4d", added_money_cents: 3333 });
  const ids = await enterAll(s, s.cls, crowd(9));
  await runAll(ids, [15.0, 15.499, 15.5, 15.999, 16.0, 16.4, 16.5, 17.9, "NT"]);
  await finalize(s.cls);
  const r = await won(s.cls);
  must(r.map((x) => x.division).join() === "1D,1D,2D,2D,3D,3D,4D,4D,", r.map((x) => x.division).join());
  must(sum(r) === await purse(s.cls), `${sum(r)} paid of ${await purse(s.cls)}`);
  must(r[8].cents === 0 && r[8].place === null, "no time, no money");
  const line = await one(`select sum(rp.amount_cents)::int c from horsegpt.result_payouts rp join horsegpt.results x on x.id = rp.result_id where x.class_id = $1`, [s.cls]);
  must(line.c === sum(r), "the names to pay add up to the same money");
});
await check("a tie shares the money of the places it covers, to the cent, and the next place is skipped", async () => {
  const s = await office({ payout_by: "rule", payout_rule_id: await ruleId("nbha_4d"), division_count: 1, places_paid: 3, payback_pct: 100, added_money_cents: 1 });
  const ids = await enterAll(s, s.cls, crowd(4)); // 20001 cents at 50, 30, 20
  await runAll(ids, [15.1, 15.1, 15.3, 15.9]);
  await finalize(s.cls);
  const r = await won(s.cls);
  must(r[0].place === 1 && r[1].place === 1 && r[0].tie_count === 2 && r[2].place === 3, JSON.stringify(r));
  must(Math.abs(r[0].cents - r[1].cents) <= 1 && r[0].cents + r[1].cents === 16001, `${r[0].cents} and ${r[1].cents}`);
  must(sum(r) === 20001 && r[3].cents === 0, JSON.stringify(r));
});
await check("a division nobody ran in hands its money to the others, and empty places are shared", async () => {
  const s = await byRule("nbha_4d", { division_count: 4, kind: "4d" });
  const ids = await enterAll(s, s.cls, crowd(5));
  await runAll(ids, [15.0, 15.1, 16.0, 16.1, 16.2]); // nobody in 2D or 4D
  await finalize(s.cls);
  const r = await won(s.cls);
  must(sum(r) === 25000, `all $250 is paid: ${sum(r)}`);
  const one1 = sum(r.filter((x) => x.division === "1D")); const three = sum(r.filter((x) => x.division === "3D"));
  must(Math.abs(one1 / three - 35 / 20) < 0.01, `kept in the ratio of the divisions: ${one1} and ${three}`);
});
await check("'keep' leaves an empty division's money with the show", async () => {
  const s = await byRule("nbha_4d", { division_count: 4, kind: "4d", unfilled: "keep" });
  const ids = await enterAll(s, s.cls, crowd(4));
  await runAll(ids, [15.0, 15.1, 15.2, 15.3]);
  await finalize(s.cls);
  must(sum(await won(s.cls)) === 7000, "35 percent of $200");
});
await check("working it out twice changes nothing, and a corrected time moves the money", async () => {
  const s = await byRule("nbha_4d", { division_count: 1 });
  const ids = await enterAll(s, s.cls, crowd(3));
  await runAll(ids, [15.0, 15.1, 15.2]);
  await finalize(s.cls); const a = JSON.stringify(await won(s.cls));
  await finalize(s.cls); must(JSON.stringify(await won(s.cls)) === a, "same again");
  await runAll([ids[2]], [14.9]);
  await finalize(s.cls);
  const r = await won(s.cls);
  must(r[0].rider_name === "Sample Rider 3" && r[0].cents > 0 && sum(r) === 15000, JSON.stringify(r));
});
await check("judged classes: every judge must be in, the rule makes one score, and the highest wins", async () => {
  const s = await office({ judges: 3, score_rule: "drop_high_low", division_count: 1, payout_by: "rule", payout_rule_id: await ruleId("house") });
  const ids = await enterAll(s, s.cls, crowd(2));
  const judge = async (e, n, v) => (await one(`select horsegpt.judge_score_save($1, $2, $3) t`, [e, n, v])).t;
  must(await judge(ids[0], 1, 70) === null && await judge(ids[0], 2, 72) === null, "waits for the third judge");
  must((await rows(`select 1 from horsegpt.run_scores where entry_id = $1`, [ids[0]])).length === 2, "the office sees the scores that are in");
  must(Number(await judge(ids[0], 3, 75)) === 72, "highest and lowest left out");
  for (const [n, v] of [[1, 80], [2, 60], [3, 73]]) await judge(ids[1], n, v);
  await mustFail(`select horsegpt.judge_score_save($1, 4, 70)`, [ids[0]], /HG_BAD_VALUE/);
  await finalize(s.cls);
  const r = await won(s.cls);
  must(r[0].rider_name === "Sample Rider 2" && r[0].place === 1 && r[1].place === 2, JSON.stringify(r));
});
await check("rounds: a second go, the average of both, a short go for the fastest, and a side pot, each from its own money", async () => {
  const s = await byRule("nbha_4d", { division_count: 1, added_money_cents: 100000 });
  const ids = await enterAll(s, s.cls, crowd(4)); // $200 in fees and $1,000 added
  const add = async (p) => (await one(`select horsegpt.class_add_round($1, $2) id`, [s.cls, JSON.stringify(p)])).id;
  await mustFail(`select horsegpt.class_add_round($1, '{"as":"short_go"}')`, [s.cls], /HG_NO_RUNS/);
  const go2 = await add({ as: "next_go", share_pct: 30 }); const avg = await add({ as: "average", share_pct: 40 });
  await mustFail(`select horsegpt.class_add_round($1, '{"as":"next_go","share_pct":31}')`, [s.cls], /HG_OVER_100: 70/);
  await mustFail(`select horsegpt.class_add_round($1, '{"as":"next_go"}')`, [go2], /HG_ROUND_OF_ROUND/);
  const pot = await add({ as: "sidepot", fee_cents: 1000 });
  must(await purse(s.cls) === 36000 && await purse(go2) === 36000 && await purse(avg) === 48000, "30, 30 and 40 percent of $1,200");
  must((await one(`select horsegpt.class_ride_enter($1, $2) n`, [pot, [ids[1], ids[2]]])).n === 2 && (await one(`select horsegpt.class_ride_enter($1, $2) n`, [pot, [ids[1]]])).n === 0, "in the pot once");
  must(await purse(pot) === 2000, "two at $10");
  await runAll(ids, [15.0, 15.4, 15.2, "NT"]);
  const second = (await rows(`select id from horsegpt.entries where class_id = $1 order by rider_name`, [go2])).map((r) => r.id);
  must(second.length === 4, "everyone goes again");
  await runAll(second, [16.0, 15.1, 15.9, 15.0]);
  await mustFail(`select horsegpt.office_save_run((select id from horsegpt.entries where class_id = $1 limit 1), 15.0)`, [pot], /HG_RIDES/);
  for (const c of [s.cls, go2, avg, pot]) await finalize(c);
  const a = await won(avg);
  must(a[0].rider_name === "Sample Rider 2" && a.find((x) => x.rider_name === "Sample Rider 4").place === null, JSON.stringify(a)); // 30.5 beats 31.0 and 31.1; a no-time is out of the average
  must((await won(pot))[0].rider_name === "Sample Rider 3", "fastest of the two in the pot");
  must(sum(await won(s.cls)) + sum(await won(go2)) + sum(a) + sum(await won(pot)) === 122000, "every dollar of fees, added money and pot");
  const short = await add({ as: "short_go", top: 2 });
  must((await rows(`select rider_name from horsegpt.entries where class_id = $1 order by 1`, [short])).map((r) => r.rider_name).join() === "Sample Rider 1,Sample Rider 3", "the two fastest of the first go");
});
await check("an owner and a breeder take their part of each place and the rider gets the rest, to the cent", async () => {
  const s = await byRule("nbha_4d", { division_count: 1, added_money_cents: 1 });
  await db.query(`select horsegpt.class_payees_save($1, '{"owner":33,"breeder":10}')`, [s.cls]);
  await mustFail(`select horsegpt.class_payees_save($1, '{"owner":60,"breeder":50}')`, [s.cls], /HG_OVER_100/);
  const ids = await enterAll(s, s.cls, crowd(2));
  await runAll(ids, [15.0, 15.1]);
  await finalize(s.cls);
  const p = await rows(`select rp.id, rp.payee_role, rp.amount_cents::int cents from horsegpt.result_payouts rp join horsegpt.results r on r.id = rp.result_id where r.class_id = $1`, [s.cls]);
  must(sum(p) === 10001 && p.find((x) => x.payee_role === "owner").cents === 3300, JSON.stringify(p));
  await db.query(`select horsegpt.payout_name_save($1, 'Sample Breeder')`, [p.find((x) => x.payee_role === "breeder").id]);
  await finalize(s.cls);
  must((await rows(`select 1 from horsegpt.payouts_due($1) where payee_name = 'Sample Breeder'`, [s.event])).length === 1, "the typed name is kept");
});
await check("paying: one line per person, never more than is owed, a double tap pays once, and a void puts it back", async () => {
  const s = await byRule("nbha_4d", { division_count: 1 });
  const ids = await enterAll(s, s.cls, crowd(3));
  await runAll(ids, [15.0, 15.1, 15.2]);
  await finalize(s.cls);
  const [w] = await rows(`select * from horsegpt.payouts_due($1)`, [s.event]); const tap = randomUUID();
  const pay = `select horsegpt.payout_pay($1, $2, $3, 'check', $4, $5) id`;
  await mustFail(pay, [s.event, w.payee_key, Number(w.due_cents) + 1, "101", null], /HG_TOO_MUCH/);
  const id = (await one(pay, [s.event, w.payee_key, w.due_cents, "101", tap])).id;
  must((await one(pay, [s.event, w.payee_key, w.due_cents, "101", tap])).id === id, "the second tap finds the first");
  await mustFail(pay, [s.event, w.payee_key, 1, "102", null], /HG_TOO_MUCH/);
  const left = async (k) => Number((await one(`select amount_cents c from horsegpt.event_settlement($1) where line = $2`, [s.event, k])).c);
  must(await left("left_to_pay") === 15000 - Number(w.due_cents) && await left("paid") === Number(w.due_cents), "the books know");
  await db.query(`select horsegpt.payout_check_set($1, 'void', 'Lost')`, [id]);
  must(await left("left_to_pay") === 15000, "owed again");
  must(Number((await one(`select sum(amount_cents) c from horsegpt.office_ledger where event_id = $1`, [s.event])).c) === 0, "the money book is back to zero");
  await mustFail(`select horsegpt.payout_check_set($1, 'claimed')`, [id], /HG_VOID/);
  await mustFail(`insert into horsegpt.payout_checks (event_id, payee_key, payee_name, amount_cents) values ($1, 'x', 'x', 1)`, [s.event], /permission denied/);
});
await check("the tax list adds a person's checks across shows, leaves voids out, and marks who passed the line", async () => {
  const s = await byRule("nbha_4d", { division_count: 1, added_money_cents: 300000 });
  const ids = await enterAll(s, s.cls, crowd(2));
  await runAll(ids, [15.0, 15.1]);
  await finalize(s.cls);
  for (const d of await rows(`select * from horsegpt.payouts_due($1) where due_cents > 0`, [s.event])) await db.query(`select horsegpt.payout_pay($1, $2, $3, 'cash')`, [s.event, d.payee_key, d.due_cents]);
  const t = await rows(`select * from horsegpt.payout_tax_list(extract(year from now())::int)`);
  must(t.length === 1 && Number(t[0].paid_cents) === 310000 && t[0].over, JSON.stringify(t));
  await signIn(await member());
  must((await rows(`select * from horsegpt.payout_tax_list(extract(year from now())::int)`)).length === 0, "nobody else's payees");
});
await check("outsiders and gate volunteers can't touch or read the money", async () => {
  const s = await byRule("nbha_4d", { division_count: 1 });
  const ids = await enterAll(s, s.cls, crowd(1));
  await runAll(ids, [15.0]); await finalize(s.cls);
  const { payee_key, due_cents } = await one(`select * from horsegpt.payouts_due($1)`, [s.event]);
  await db.query(`select horsegpt.payout_pay($1, $2, $3, 'check', '7')`, [s.event, payee_key, due_cents]);
  for (const who of [await member(), await staff(s, "gate")]) {
    await signIn(who);
    for (const [sql, p] of [[`select horsegpt.class_finalize($1)`, [s.cls]], [`select * from horsegpt.payouts_due($1)`, [s.event]], [`select horsegpt.payout_pay($1, $2, 1, 'cash')`, [s.event, payee_key]], [`select * from horsegpt.event_settlement($1)`, [s.event]],
      [`select horsegpt.class_payees_save($1, '{}')`, [s.cls]], [`select horsegpt.class_add_round($1, '{"as":"average"}')`, [s.cls]], [`select horsegpt.class_tie_roll($1, '1D', 1)`, [s.cls]], [`select horsegpt.class_pull_runs($1)`, [s.cls]]]) await mustFail(sql, p, /HG_NOT_ALLOWED/);
    must(!(await rows(`select 1 from horsegpt.payout_checks`)).length, "no checks to read");
  }
});
await check("only site staff change a payout rule, the shares must add up, and the change is logged with a reason", async () => {
  const id = await ruleId("house"); const save = `select horsegpt.payout_rule_save($1, $2, $3)`;
  await signIn(await member());
  await mustFail(save, [id, '{"name":"Mine"}', "because"], /HG_NOT_ALLOWED/);
  await mustFail(`update horsegpt.payout_rules set name = 'Mine'`, [], /permission denied/);
  await signIn(await admin());
  await mustFail(save, [id, '{"division_splits":{"4":[40,30,20]}}', "Try it"], /HG_NOT_100/);
  await mustFail(save, [id, '{"name":"New"}', " "], /HG_REASON/);
  await db.query(save, [id, '{"division_splits":{"2":[55,45]}}', "Show asked"]);
  await asOwner();
  must((await rows(`select 1 from horsegpt.audit_log where action = 'payout_rule_save' and target_id = $1`, [id])).length === 1, "logged");
});
await check("a tied place can be rolled for, once per tie, and only where there is one", async () => {
  const s = await byRule("nbha_4d", { division_count: 1 });
  const ids = await enterAll(s, s.cls, crowd(3));
  await runAll(ids, [15.0, 15.0, 15.2]); await finalize(s.cls);
  must((await one(`select horsegpt.class_tie_roll($1, '1D', 1) n`, [s.cls])).n === 2, "two in the roll");
  await mustFail(`select horsegpt.class_tie_roll($1, '1D', 3)`, [s.cls], /HG_NO_TIE/);
  const r = await rows(`select prize_rank, money_cents from horsegpt.results where class_id = $1 and place = 1 order by 1`, [s.cls]);
  must(r[0].prize_rank === 1 && r[1].prize_rank === 2 && r[0].money_cents === r[1].money_cents, "the prize goes to one, the money stays shared");
  await setClass(s.cls, { status: "results_in" }); await signIn(s.owner); await finalize(s.cls);
  must((await one(`select count(prize_rank)::int n from horsegpt.results where class_id = $1`, [s.cls])).n === 2, "kept when the class is worked out again");
});
await finish();
