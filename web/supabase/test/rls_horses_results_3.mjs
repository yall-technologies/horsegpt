// Row-level security and RPC tests for 20261216120000_horsegpt_horses_results.sql, run AS the signed-in role
// ("authenticated" with a JWT subject), as "anon", and as "service_role" for the server-only functions.
// Usage: DATABASE_URL=postgres://... node supabase/test/rls_horses_results_3.mjs
// Part 3 of 4.
import { randomUUID } from "node:crypto";
import { check, db, as, asOwner, mustFail, finish } from "./harness/rls-harness.mjs";
import { q, one, n, expect, member, admin, producer, horse, event, enter } from "./harness/horses_results-helpers.mjs";

await check("draw: office draws with spacing for one rider's horses; members see the draw; members cannot draw", async () => {
  const p = await producer(), a = await member(), m = await member();
  const ev = await event(p);
  const riders = [];
  for (let i = 0; i < 4; i++) riders.push(await member());
  const ha = [await horse(a), await horse(a)];
  await enter(a, ev, { animal: ha[0], riderName: "Same Rider" });
  await enter(a, ev, { animal: ha[1], riderName: "Same Rider" });
  for (const r of riders) await enter(r, ev, { riderName: "R" + r.slice(0, 3) });
  await as("authenticated", m);
  await mustFail(`select horsegpt.producer_draw_class($1)`, [ev.cls], /HG_NOT_ALLOWED/);
  await mustFail(`select * from horsegpt.event_draw_list($1)`, [ev.cls], /HG_NOT_DRAWN/);
  await as("authenticated", p);
  await db.query(`update horsegpt.classes set starts_at = '2027-01-09 10:00+00' where id = $1`, [ev.cls]);
  expect((await one(`select horsegpt.producer_draw_class($1, 3, 60, 4, 10) n`, [ev.cls])).n === 6, "draw count wrong");
  const pos = await q(`select draw_position, entrant_id, ride_at, drag_before from horsegpt.entries where class_id = $1 order by draw_position`, [ev.cls]);
  const mine = pos.filter((r) => r.entrant_id === a).map((r) => r.draw_position);
  expect(Math.abs(mine[0] - mine[1]) >= 3, "same rider's horses not spaced: " + mine);
  expect(pos[4].drag_before === true, "drag not placed after 4 runs");
  await as("authenticated", m);
  const dl = await q(`select * from horsegpt.event_draw_list($1)`, [ev.cls]);
  expect(dl.length === 6 && dl[0].draw_position === 1, "draw list wrong");
});
await check("draw: the show office sees a private horse's name on its draw; other members still see 'Horse'", async () => {
  const p = await producer(), a = await member(), m = await member();
  const ev = await event(p);
  const priv = await horse(a, { name: "SECRET FILLY", visibility: "private" });
  await enter(a, ev, { animal: priv, riderName: "Owner Rider", horseName: "SECRET FILLY" });
  await as("authenticated", p);
  await db.query(`select horsegpt.producer_draw_class($1, 1)`, [ev.cls]);
  const office = await q(`select horse_name from horsegpt.event_draw_list($1)`, [ev.cls]);
  expect(office.length === 1 && office[0].horse_name === "SECRET FILLY", "office draw hides the horse: " + JSON.stringify(office));
  await as("authenticated", m);
  const pub = await q(`select horse_name from horsegpt.event_draw_list($1)`, [ev.cls]);
  expect(pub.length === 1 && pub[0].horse_name === "Horse", "private horse name leaked to another member: " + JSON.stringify(pub));
  await asOwner();
});
await check("live office: save runs offline-safe, scorer wins, live board up now / on deck, finalize divisions, ties and money", async () => {
  const p = await producer(), sec = await member(), scorer = await member(), m = await member();
  const ev = await event(p);
  await as("authenticated", p);
  await db.query(`insert into horsegpt.event_staff (event_id, user_id, role) values ($1, $2, 'secretary'), ($1, $3, 'scorer')`, [ev.event, sec, scorer]);
  await db.query(`insert into horsegpt.class_divisions (class_id, division, purse_cents, payout_pcts) values ($1, '1D', 100000, '{50,30,20}'), ($1, '2D', 50000, '{60,40}')`, [ev.cls]);
  const ents = [];
  for (let i = 0; i < 6; i++) {
    const r = await member();
    ents.push(await enter(r, ev, { riderName: "Rider " + i, horseName: "Horse " + i }));
  }
  await as("authenticated", p);
  await db.query(`select horsegpt.producer_draw_class($1, 1)`, [ev.cls]);
  const order = (await q(`select id from horsegpt.entries where class_id = $1 order by draw_position`, [ev.cls])).map((r) => r.id);
  await as("authenticated", m);
  await mustFail(`select horsegpt.office_save_run($1, 15.1)`, [order[0]], /HG_NOT_ALLOWED/);
  await as("authenticated", scorer);
  const cu = randomUUID();
  const r0 = (await one(`select horsegpt.office_save_run($1, 15.100, '15.100', null, null, null, $2, 'tablet-1') id`, [order[0], cu])).id;
  const again = (await one(`select horsegpt.office_save_run($1, 15.100, '15.100', null, null, null, $2, 'tablet-1') id`, [order[0], cu])).id;
  expect(r0 === again, "offline resend made a second row");
  await as("authenticated", sec);
  await mustFail(`select horsegpt.office_save_run($1, 16.0)`, [order[0]], /HG_SCORER_WINS/);
  const times = [15.100, 15.100, 15.4, 15.62, null];
  for (let i = 1; i < 5; i++) {
    await db.query(`select horsegpt.office_save_run($1, $2::numeric, null, $3)`, [order[i], times[i], times[i] === null ? "NT" : null]);
  }
  await as("authenticated", m);
  const board = await q(`select * from horsegpt.live_class_board($1)`, [ev.cls]);
  const up = board.find((r) => r.slot === "up_now");
  expect(up && up.draw_position === 6 && Number(up.time_to_beat) === 15.1, "up now / time to beat wrong: " + JSON.stringify(up));
  expect(board.filter((r) => r.slot === "result").length === 5, "results missing from board");
  expect((await one(`select status from horsegpt.events where id = $1`, [ev.event])).status === "live", "event not live");
  await mustFail(`select horsegpt.class_finalize($1)`, [ev.cls], /HG_NOT_ALLOWED/);
  await as("authenticated", sec);
  expect((await one(`select horsegpt.class_finalize($1, true) n`, [ev.cls])).n === 5, "finalize count wrong");
  const res = await q(`select * from horsegpt.class_results($1)`, [ev.cls]);
  const firsts = res.filter((r) => r.division === "1D" && r.place === 1);
  expect(firsts.length === 2 && firsts[0].place_label === "T-1", "tie not shown as T-1: " + JSON.stringify(res));
  expect(firsts.every((r) => r.money_cents === "40000"), "tied places did not split 50%+30%: " + firsts.map((r) => r.money_cents));
  const d1 = res.find((r) => Number(r.time_seconds) === 15.4);
  expect(d1.division === "1D" && d1.place === 3 && d1.money_cents === "20000", "15.4 should be 1D 3rd: " + JSON.stringify(d1));
  const d2 = res.find((r) => Number(r.time_seconds) === 15.62);
  expect(d2.division === "2D" && d2.place === 1 && d2.money_cents === "30000", "15.62 should be 2D 1st: " + JSON.stringify(d2));
  expect(res.find((r) => r.no_time_code === "NT").place === null, "no-time row placed");
  const cut = await q(`select division, cutoff_seconds from horsegpt.class_divisions where class_id = $1 order by sort`, [ev.cls]);
  expect(cut.length === 4 && cut[1].cutoff_seconds === "15.600", "cutoffs wrong: " + JSON.stringify(cut));
  expect(res.every((r) => r.status === "official"), "not official after finalize");
  const pay = await n(`select count(*) n from horsegpt.result_payouts`);
  expect(pay === 4, "payout rows wrong: " + pay);
  const purse = await one(`select * from horsegpt.class_purse($1)`, [ev.cls]);
  expect(purse.entries === 6 && purse.purse_cents === "48000" && purse.nbha_rule_ok === true, "purse wrong: " + JSON.stringify(purse));
  const rep = await one(`select * from horsegpt.producer_event_report($1)`, [ev.event]);
  expect(rep.entries === 6 && rep.paid_out_cents === "130000", "report wrong: " + JSON.stringify(rep));
  await as("authenticated", m);
  await mustFail(`select * from horsegpt.producer_event_report($1)`, [ev.event], /HG_NOT_ALLOWED/);
});
await check("payout helpers: NBHA rule, payout calculator, D cutoffs", async () => {
  const a = await member();
  await as("authenticated", a);
  const r = await one(`select horsegpt.payout_rule_ok_nbha(75, 25, 0) a, horsegpt.payout_rule_ok_nbha(70, 30, 0) b, horsegpt.payout_rule_ok_nbha(70, 30, 100000) c`);
  expect(r.a === true && r.b === false && r.c === true, "NBHA rule wrong");
  const c = await one(`select * from horsegpt.payout_calc(100, 5000, 1000, 50000)`);
  expect(c.gross_cents === "500000" && c.office_cents === "100000" && c.purse_cents === "450000", "calc wrong");
  const d = await q(`select * from horsegpt.d_cutoffs(15.0, 4, 0.5)`);
  expect(d.length === 4 && d[3].starts_at_seconds === "16.5", "cutoffs wrong");
});
await check("results upload: rights link, preview rows, payout check, publish door, source gate, class switch, revoke, correction", async () => {
  const p = await producer(), m = await member(), boss = await admin();
  const ev = await event(p, { show: false });
  const regHorse = await horse(m, { name: "Reg Horse" });
  await as("authenticated", m);
  await db.query(`select horsegpt.animal_identifier_add($1, 'registration', 'AQHA 777')`, [regHorse]);
  await mustFail(`insert into horsegpt.result_uploads (event_id) values ($1)`, [ev.event], /row-level security/);
  await as("authenticated", p);
  await mustFail(`insert into horsegpt.result_uploads (event_id, data_source_id) values ($1, null)`, [ev.event], /permission denied/);
  const up = (await one(`insert into horsegpt.result_uploads (event_id, file_path, file_name, format) values ($1, $2, 'res.csv', 'equistat17') returning id`, [ev.event, `${p}/res.csv`])).id;
  await mustFail(`insert into horsegpt.result_uploads (event_id, file_path) values ($1, $2)`, [ev.event, `${m}/x.csv`], /result_uploads_own_folder/);
  await db.query(`insert into horsegpt.result_upload_rows (upload_id, row_no, class_name, division, place, horse_name, rider_name, time_text, time_seconds, money_cents, registration_no) values
    ($1, 1, 'Open 4D', '1D', 1, 'Reg Horse', 'Pat Rider', '15.101', 15.101, 50000, 'aqha-777'),
    ($1, 2, 'Open 4D', '1D', 2, 'Horse B', 'Sam Rider', '15.300', 15.3, 30000, null),
    ($1, 3, 'Open 4D', '1D', 3, 'Horse C', 'Lee Rider', '15.700', 15.7, 10000, null),
    ($1, 4, 'Youth', null, 1, 'Horse D', 'Kid Rider', '16.000', 16.0, 5000, null)`, [up]);
  const chk = await q(`select * from horsegpt.upload_payout_check($1)`, [up]);
  expect(chk.find((r) => r.row_no === 3).differs === true && chk.find((r) => r.row_no === 3).computed_division === "2D", "payout check missed the D error");
  await mustFail(`select horsegpt.upload_ready($1)`, [up], /HG_RIGHTS_NEEDED/);
  const tok = (await one(`select horsegpt.upload_rights_link($1) t`, [up])).t;
  await as("authenticated", m);
  expect(await n(`select count(*) n from horsegpt.result_uploads`) + await n(`select count(*) n from horsegpt.result_upload_rows`) === 0, "member sees uploads");
  await mustFail(`select horsegpt.upload_rights_link($1)`, [up], /HG_NOT_ALLOWED/);
  await as("service_role", null);
  await mustFail(`select horsegpt.confirm_upload_rights('bad-token', 'Jo Producer')`, [], /HG_BAD_TOKEN/);
  expect((await one(`select horsegpt.confirm_upload_rights($1, 'Jo Producer') id`, [tok])).id === up, "rights not confirmed");
  await mustFail(`select horsegpt.confirm_upload_rights($1, 'Jo Producer')`, [tok], /HG_BAD_TOKEN/);
  await as("authenticated", p);
  expect((await one(`select horsegpt.upload_ready($1) s`, [up])).s === "confirmed", "not confirmed");
  const late = await db.query(`update horsegpt.result_upload_rows set horse_name = 'late edit' where upload_id = $1`, [up]);
  expect(late.rowCount === 0, "rows editable after confirm");
  await as("service_role", null);
  expect((await one(`select horsegpt.publish_due_uploads() n`)).n === 1, "publish session did not publish");
  await as("authenticated", p);
  const pub = await q(`select r.*, c.name cname from horsegpt.results r join horsegpt.classes c on c.id = r.class_id where r.upload_id = $1 order by r.time_seconds`, [up]);
  expect(pub.length === 4 && pub[0].animal_id === regHorse && pub[0].status === "official", "publish/match wrong: " + JSON.stringify(pub[0]));
  expect(pub.some((r) => r.cname === "Youth"), "missing class not created");
  await as("service_role", null);
  const targets = await q(`select * from horsegpt.results_alert_targets($1)`, [up]);
  expect(targets.some((t) => t.user_id === m && t.reason === "horse_owner"), "horse owner not alerted");
  await as("authenticated", m);
  expect(await n(`select count(*) n from horsegpt.results where upload_id = $1`, [up]) === 1, "member should see only own horse's row while class switch is off");
  await as("authenticated", p);
  await db.query(`update horsegpt.classes set show_on_horsegpt = true where event_id = $1`, [ev.event]);
  await as("authenticated", m);
  expect(await n(`select count(*) n from horsegpt.results where upload_id = $1`, [up]) === 4, "switched-on class not visible");
  expect(await n(`select count(*) n from horsegpt.result_payouts`) === 4, "payout rows not visible");
  await as("authenticated", boss);
  const held = (await one(`insert into horsegpt.data_sources (name, kind) values ('Held', 'platform') returning id`)).id;
  await db.query(`select horsegpt.admin_set_source($1, null, $2)`, [held, up]);
  await mustFail(`update horsegpt.results set data_source_id = $1 where upload_id = $2`, [held, up], /permission denied/);
  await as("authenticated", p);
  await mustFail(`select horsegpt.admin_set_source($1, null, $2)`, [held, up], /Only an admin/);
  const other = await member();
  await as("authenticated", other);
  expect(await n(`select count(*) n from horsegpt.results where upload_id = $1`, [up]) === 0, "held source still public");
  await as("authenticated", boss);
  await db.query(`update horsegpt.data_sources set released = true where id = $1`, [held]);
  await as("authenticated", other);
  expect(await n(`select count(*) n from horsegpt.results where upload_id = $1`, [up]) === 4, "released source hidden");
  await as("authenticated", boss);
  await db.query(`update horsegpt.data_sources set killed = true where id = $1`, [held]);
  await as("authenticated", other);
  expect(await n(`select count(*) n from horsegpt.results where upload_id = $1`, [up]) === 0, "kill switch did not hide");
  await as("authenticated", boss);
  await db.query(`update horsegpt.data_sources set killed = false where id = $1`, [held]);
  // row correction
  await as("authenticated", p);
  const row2 = pub.find((r) => r.horse_name === "Horse B");
  await as("authenticated", other);
  await mustFail(`select horsegpt.result_correct($1, '{"time_seconds": 15.2}')`, [row2.id], /HG_NOT_ALLOWED/);
  await as("authenticated", p);
  const fixed = (await one(`select horsegpt.result_correct($1, '{"time_seconds": 15.2, "time_text": "15.200"}') id`, [row2.id])).id;
  const old = await one(`select status from horsegpt.results where id = $1`, [row2.id]);
  expect(old.status === "superseded", "old row not superseded");
  await as("authenticated", other);
  const seen = await q(`select id, status, time_text from horsegpt.results where upload_id = $1 and horse_name = 'Horse B'`, [up]);
  expect(seen.length === 1 && seen[0].id === fixed && seen[0].status === "corrected", "correction not shown alone");
  // revoke the class
  await mustFail(`select horsegpt.revoke_results(null, $1, 'x')`, [pub[0].class_id], /HG_NOT_ALLOWED/);
  await as("authenticated", p);
  expect((await one(`select horsegpt.revoke_results(null, $1, 'producer asked') n`, [pub[0].class_id])).n === 3, "revoke count wrong");
  await as("authenticated", other);
  expect(await n(`select count(*) n from horsegpt.results where class_id = $1`, [pub[0].class_id]) === 0, "revoked rows still visible");
  await as("authenticated", p);
  expect(await n(`select count(*) n from horsegpt.results where class_id = $1 and status = 'revoked'`, [pub[0].class_id]) === 3, "audit stub gone");
});
await check("upload versions: a new file replaces the old one; flagged rows block publish unless an admin forces it", async () => {
  const p = await producer(), boss = await admin(), m = await member();
  const ev = await event(p);
  await as("authenticated", boss);
  const v1 = (await one(`insert into horsegpt.result_uploads (event_id) values ($1) returning id`, [ev.event])).id;
  await db.query(`insert into horsegpt.result_upload_rows (upload_id, row_no, class_name, place, horse_name, rider_name, time_seconds) values ($1, 1, 'Open 4D', 1, 'Old', 'A', 15.0)`, [v1]);
  expect((await one(`select horsegpt.upload_ready($1, true) s`, [v1])).s === "published", "admin path did not publish");
  await as("authenticated", p);
  const v2 = (await one(`insert into horsegpt.result_uploads (event_id, version, replaces_upload_id, file_path) values ($1, 2, $2, null) returning id`, [ev.event, v1])).id;
  await db.query(`insert into horsegpt.result_upload_rows (upload_id, row_no, class_name, place, horse_name, rider_name, time_seconds, issues) values ($1, 1, 'Open 4D', 1, 'New', 'A', 14.9, '{"no time code"}')`, [v2]);
  const tok = (await one(`select horsegpt.upload_rights_link($1) t`, [v2])).t;
  await as("service_role", null);
  await db.query(`select horsegpt.confirm_upload_rights($1, 'Jo')`, [tok]);
  await as("authenticated", p);
  await db.query(`select horsegpt.upload_ready($1)`, [v2]);
  await mustFail(`select horsegpt.publish_upload($1)`, [v2], /HG_ROWS_NEED_REVIEW/);
  await mustFail(`select horsegpt.publish_upload($1, true)`, [v2], /only an admin/);
  await as("authenticated", m);
  await mustFail(`select horsegpt.publish_upload($1)`, [v2], /HG_NOT_ALLOWED/);
  await as("authenticated", boss);
  expect((await one(`select horsegpt.publish_upload($1, true) n`, [v2])).n === 1, "forced publish failed");
  await as("authenticated", m);
  const r = await q(`select horse_name, status from horsegpt.results where event_id = $1`, [ev.event]);
  expect(r.length === 1 && r[0].horse_name === "New" && r[0].status === "corrected", "new version did not replace old: " + JSON.stringify(r));
  await as("authenticated", p);
  await db.query(`select horsegpt.revoke_results($1)`, [v2]);
  expect((await one(`select status from horsegpt.result_uploads where id = $1`, [v2])).status === "revoked", "upload not revoked");
});
await check("judged class: scores with no times place highest first, ties share money (20261217061000)", async () => {
  const p = await producer();
  const ev = await event(p);
  await as("authenticated", p);
  await db.query(`insert into horsegpt.class_divisions (class_id, division, purse_cents, payout_pcts) values ($1, '1D', 100000, '{50,30,20}')`, [ev.cls]);
  const ents = [];
  for (let i = 0; i < 5; i++) ents.push(await enter(await member(), ev, { riderName: "Judged " + i, horseName: "Horse " + i }));
  await as("authenticated", p);
  const scores = [218.5, 221, 221, 215, null];
  for (let i = 0; i < 5; i++) {
    await db.query(`select horsegpt.office_save_run($1, null, null, $2, $3::numeric)`, [ents[i], scores[i] === null ? "NS" : null, scores[i]]);
  }
  expect((await one(`select horsegpt.class_finalize($1, true) n`, [ev.cls])).n === 5, "finalize count wrong");
  const res = await q(`select score, place, tie_count, money_cents, division from horsegpt.results where class_id = $1 order by place nulls last, score desc`, [ev.cls]);
  const s = (v) => res.filter((r) => Number(r.score) === v);
  expect(s(221).every((r) => r.place === 1 && r.tie_count === 2 && r.money_cents === "40000"), "221 tie not 1st sharing 50%+30%: " + JSON.stringify(res));
  expect(s(218.5)[0].place === 3 && s(218.5)[0].money_cents === "20000", "218.5 should be 3rd with 20%: " + JSON.stringify(res));
  expect(s(215)[0].place === 4 && !(Number(s(215)[0].money_cents) > 0), "215 should be 4th, unpaid: " + JSON.stringify(res));
  expect(res.find((r) => r.score === null).place === null, "no-score row placed");
  const cls = await one(`select status from horsegpt.classes where id = $1`, [ev.cls]);
  expect(cls.status === "final", "class not final");
});

await finish();
