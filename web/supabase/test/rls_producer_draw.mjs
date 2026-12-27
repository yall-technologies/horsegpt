// Producer office, the day of the show: the draw, moves, friends, ride times, back numbers, scratches, notices, the announcer and the big screen (20261226203200).
// Usage: DATABASE_URL=postgres://... node supabase/test/rls_producer_draw.mjs
import { asOwner, check, db, finish, mustFail } from "./harness/rls-harness.mjs";
import { member } from "./harness/screen_gaps-helpers.mjs";
import { flag, must, one, rows, setting, signIn } from "./harness/events-helpers.mjs";
import { crowd, enterAll, office, runAll, setClass, staff } from "./harness/producer-helpers.mjs";

const draw = (cls, gap = 3, secs = null, every = null, mins = null) => one(`select horsegpt.producer_draw_class($1, $2, $3, $4, $5) n`, [cls, gap, secs, every, mins]);
const order = (cls) => rows(`select id, rider_name, horse_name, draw_position pos, ride_at, drag_before from horsegpt.entries where class_id = $1 and draw_position is not null and status not in ('scratched', 'cancelled') order by draw_position`, [cls]);
/** The fewest places between two runs of one rider. */
const closest = (list) => { const last = new Map(); let min = Infinity; list.forEach((r, i) => { if (last.has(r.rider_name)) min = Math.min(min, i - last.get(r.rider_name)); last.set(r.rider_name, i); }); return min; };

await check("one rider's horses are kept apart, for walk-ins with only a typed name too, in twenty draws", async () => {
  const s = await office();
  await enterAll(s, s.cls, [["Sample Ann", "A1"], ["Sample Ann", "A2"], [" sample ann ", "A3"], ["Sample Bo", "B1"], ["Sample Bo", "B2"], ...crowd(7)]);
  for (let i = 0; i < 20; i++) {
    must((await draw(s.cls, 4)).n === 12, "all twelve");
    const list = (await order(s.cls)).map((r) => ({ ...r, rider_name: r.rider_name.trim().toLowerCase() }));
    must(list.map((r) => r.pos).join() === "1,2,3,4,5,6,7,8,9,10,11,12", "places 1 to 12, no holes");
    must(closest(list) >= 4, `only ${closest(list)} apart: ${list.map((r) => r.horse_name)}`);
  }
  must((await rows(`select distinct seed from horsegpt.class_draws where class_id = $1`, [s.cls])).length === 20, "each draw is written down with its own seed");
});
await check("when there aren't enough riders to keep the gap, everyone is still drawn once", async () => {
  const s = await office();
  await enterAll(s, s.cls, [["Sample Ann", "A1"], ["Sample Ann", "A2"], ["Sample Ann", "A3"], ["Sample Bo", "B1"]]);
  must((await draw(s.cls, 10)).n === 4 && new Set((await order(s.cls)).map((r) => r.id)).size === 4, "four different entries");
});
await check("friends are drawn next to each other", async () => {
  const s = await office();
  const ids = await enterAll(s, s.cls, crowd(10));
  await mustFail(`select horsegpt.draw_together($1)`, [[ids[0]]], /HG_BUDDIES/);
  await db.query(`select horsegpt.draw_together($1)`, [[ids[2], ids[7]]]);
  for (let i = 0; i < 10; i++) {
    await draw(s.cls);
    const pos = (await order(s.cls)).filter((r) => [ids[2], ids[7]].includes(r.id)).map((r) => r.pos);
    must(pos[1] - pos[0] === 1, `places ${pos}`);
  }
});
await check("ride times count the seconds per run and the minutes for each drag", async () => {
  const s = await office();
  await setClass(s.cls, { starts_at: "2099-06-01T15:00:00Z" });
  await enterAll(s, s.cls, crowd(7));
  await draw(s.cls, 1, 60, 3, 10);
  const mins = (await order(s.cls)).map((r) => (r.ride_at - new Date("2099-06-01T15:00:00Z")) / 60000);
  must(mins.join() === "0,1,2,13,14,15,26", mins.join());
  must((await order(s.cls)).filter((r) => r.drag_before).map((r) => r.pos).join() === "4,7", "drag before the 4th and the 7th");
});
await check("a move shifts only the riders in between, a late entry slots in, and both are written down", async () => {
  const s = await office();
  await enterAll(s, s.cls, crowd(5)); await draw(s.cls);
  const a = await order(s.cls);
  await db.query(`select horsegpt.draw_move($1, 2, 'Truck trouble')`, [a[3].id]);
  must((await order(s.cls)).map((r) => r.id).join() === [a[0], a[3], a[1], a[2], a[4]].map((r) => r.id).join(), "fourth to second");
  const [late] = await enterAll(s, s.cls, [["Sample Late", "Sample Dust"]]);
  must((await one(`select horsegpt.draw_move($1, 99) p`, [late])).p === 6, "to the end, no hole");
  must((await order(s.cls)).map((r) => r.pos).join() === "1,2,3,4,5,6", "still 1 to 6");
  const log = await rows(`select kind, detail from horsegpt.class_draws where class_id = $1 order by version`, [s.cls]);
  must(log.map((l) => l.kind).join() === "random,move,late_entry" && /Truck trouble/.test(log[1].detail), JSON.stringify(log));
});
await check("once a run is saved the class can't be drawn again", async () => {
  const s = await office();
  const ids = await enterAll(s, s.cls, crowd(3)); await draw(s.cls); await runAll([ids[0]], [15.1]);
  await mustFail(`select horsegpt.producer_draw_class($1)`, [s.cls], /HG_ALREADY_RUNNING/);
});
await check("a short go runs slowest to fastest", async () => {
  const s = await office();
  const ids = await enterAll(s, s.cls, crowd(4)); await runAll(ids, [15.2, 15.0, 15.1, 16]);
  const go = (await one(`select horsegpt.class_add_round($1, '{"as":"short_go","top":3}') id`, [s.cls])).id;
  await draw(go);
  must((await order(go)).map((r) => r.rider_name.at(-1)).join() === "1,3,2", JSON.stringify(await order(go)));
});
await check("back numbers: one per rider across the show, given ones stay and are never used twice", async () => {
  const s = await office();
  await enterAll(s, s.cls, [["Sample Ann", "A1", { back_number: "12" }], ["Sample Ann", "A2"], ["Sample Bo", "B1"], ["Sample Cy", "C1"]]);
  must((await one(`select horsegpt.back_numbers_give($1, 'rider', 11) n`, [s.event])).n === 3, "three were missing");
  const n = Object.fromEntries((await rows(`select horse_name h, back_number b from horsegpt.entries where event_id = $1`, [s.event])).map((r) => [r.h, r.b]));
  must(n.A1 === "12" && n.A2 === "12" && new Set([n.B1, n.C1]).size === 2 && [n.B1, n.C1].every((x) => ["11", "13"].includes(x)), JSON.stringify(n));
});
await check("scratching keeps the reason, frees nobody else, and the gate may do it", async () => {
  const s = await office();
  const [id] = await enterAll(s, s.cls, crowd(2)); const gate = await staff(s, "gate");
  await signIn(await member()); await mustFail(`select horsegpt.entry_scratch($1, 'Lame')`, [id], /HG_NOT_ALLOWED/);
  await signIn(gate); await db.query(`select horsegpt.entry_scratch($1, 'Lame horse')`, [id]);
  must((await one(`select status, scratch_reason r from horsegpt.entries where id = $1`, [id])).r === "Lame horse", "kept");
});
await check("riders hear about a draw once, and the rider who is close gets one heads-up; both have a switch", async () => {
  const s = await office(); const rider = await member();
  const mine = await enterAll(s, s.cls, [["Sample Me", "Sample Star", { entrant_id: rider }], ...crowd(4)]);
  await draw(s.cls);
  await flag("producer_draw_notices", false); await signIn(s.owner);
  await mustFail(`select horsegpt.draw_tell($1)`, [s.cls], /HG_OFF/);
  await flag("producer_draw_notices", true); await signIn(s.owner);
  must((await one(`select horsegpt.draw_tell($1) n`, [s.cls])).n === 1, "the one member");
  await mustFail(`select horsegpt.draw_tell($1)`, [s.cls], /HG_TOLD/);
  await asOwner(); await db.query(`update horsegpt.event_updates set created_at = created_at - interval '1 minute' where class_id = $1`, [s.cls]); // the test runs in one moment
  await signIn(s.owner); await db.query(`select horsegpt.draw_move($1, 5)`, [mine[0]]);
  must((await one(`select horsegpt.draw_tell($1) n`, [s.cls])).n === 1, "a changed draw can be told again");
  await setting("producer_on_deck", 2); await signIn(s.owner);
  const list = await order(s.cls);
  await runAll(list.slice(0, 4).map((r) => r.id), [15, 15.1, 15.2, 15.3]);
  await asOwner();
  const got = await rows(`select kind from horsegpt.notifications where user_id = $1 order by created_at, id`, [rider]);
  must(got.filter((g) => g.kind === "on_deck").length === 1 && got.filter((g) => g.kind === "draw_posted").length === 2, JSON.stringify(got));
});
await check("a save sent twice from a phone is one run, and the scorer's time wins", async () => {
  const s = await office(); const [id] = await enterAll(s, s.cls, crowd(1));
  const scorer = await staff(s, "scorer"); const save = `select horsegpt.office_save_run($1, $2, null, null, null, null, $3) id`; const phone = "00000000-0000-4000-8000-000000000001";
  await signIn(scorer);
  must((await one(save, [id, 15.2, phone])).id === (await one(save, [id, 15.2, phone])).id, "same run");
  await signIn(s.owner); await mustFail(save, [id, 14.0, null], /HG_SCORER_WINS/);
});
await check("the announcer's list is for staff, leaves out who has run, and shows a home town only as its owner allows", async () => {
  const s = await office(); const rider = await member();
  await signIn(rider);
  const page = (await one(`insert into horsegpt.profiles (kind, slug, name, city, state) values ('rider', 'sample-me-page', 'Sample Me', 'Sampleton', 'TX') returning id`)).id;
  const ids = await enterAll(s, s.cls, [["Sample Me", "Sample Star", { rider_profile_id: page }], ...crowd(2)]);
  await draw(s.cls); await runAll([ids[1]], [15]);
  const list = () => rows(`select * from horsegpt.announcer_list($1)`, [s.cls]);
  must((await list()).length === 2 && (await list()).find((r) => r.rider_name === "Sample Me").rider_from === "Sampleton, TX", JSON.stringify(await list()));
  await asOwner(); await db.query(`insert into horsegpt.field_privacy (user_id, field, audience) values ($1, 'city', 'only_me') on conflict (user_id, field) do update set audience = 'only_me'`, [rider]);
  await signIn(s.owner);
  must((await list()).find((r) => r.rider_name === "Sample Me").rider_from === "TX", "the hidden town stays hidden");
  await signIn(await member()); await mustFail(`select * from horsegpt.announcer_list($1)`, [s.cls], /HG_NOT_ALLOWED/);
});
await check("the big screen follows the live board: where divisions start, and nothing for a class kept off HorseGPT", async () => {
  const s = await office({ division_count: 3, show_on_horsegpt: true });
  const ids = await enterAll(s, s.cls, crowd(2)); await draw(s.cls); await runAll(ids, [15.25, 16]);
  const fan = await member(); await signIn(fan);
  const x = (await one(`select horsegpt.board_extras($1) x`, [s.cls])).x;
  must(x.cutoffs.map((c) => Number(c.starts_at_seconds)).join() === "15.25,15.75,16.25", JSON.stringify(x));
  await setClass(s.cls, { show_on_horsegpt: false }); await signIn(fan);
  await mustFail(`select horsegpt.board_extras($1)`, [s.cls], /HG_NOT_LIVE/);
});
await check("only the office draws, and only staff read who changed a draw and the judges' sheets", async () => {
  const s = await office({ judges: 2 }); const ids = await enterAll(s, s.cls, crowd(2)); await draw(s.cls);
  await db.query(`select horsegpt.judge_score_save($1, 1, 70)`, [ids[0]]);
  for (const who of [await member(), await staff(s, "gate")]) {
    await signIn(who);
    for (const [sql, p] of [[`select horsegpt.producer_draw_class($1)`, [s.cls]], [`select horsegpt.draw_move($1, 1)`, [ids[1]]], [`select horsegpt.draw_together($1)`, [ids]], [`select horsegpt.draw_tell($1)`, [s.cls]], [`select horsegpt.back_numbers_give($1)`, [s.event]], [`select horsegpt.judge_score_save($1, 1, 9)`, [ids[0]]], [`select horsegpt.class_ride_times($1)`, [s.cls]]]) await mustFail(sql, p, /HG_NOT_ALLOWED/);
    must(!(await rows(`select 1 from horsegpt.run_scores`)).length, "a half-judged run is the office's to see");
  }
  await signIn(await member()); must(!(await rows(`select 1 from horsegpt.class_draws`)).length, "the change log names riders");
});
await finish();
