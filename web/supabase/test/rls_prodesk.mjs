// ProDesk: client horses, route day, visits, sending records with a yes, and the drug log (20261227060200). Made-up people and horses.
// Usage: DATABASE_URL=postgres://... node supabase/test/rls_prodesk.mjs
import { randomUUID } from "node:crypto";
import { asOwner, check, db, finish, mustFail } from "./harness/rls-harness.mjs";
import { birthDate, linkParent, member, page } from "./harness/profiles_social-helpers.mjs";
import { enter, same, setting, val } from "./harness/social-helpers.mjs";

const office = async (trade = "vet") => { await asOwner(); const owner = await member(); const pg = await page(owner, "business", "members"); await db.query("select horsegpt.pro_desk_save($1, $2, null, null)", [pg, trade]); return { owner, pg }; };
const horse = async (uid, name = "Sample Horse") => { await enter(uid); return val("insert into horsegpt.animals (name) values ($1) returning id", [name]); };
const row = async (uid, pg, p = {}, id = null) => { await enter(uid); return val("select horsegpt.pro_horse_save($1, $2, $3)", [pg, id, { name: "Sample Horse", ...p }]); };
const visit = async (uid, pg, h, { id = null, finish: done = true, ...p } = {}) => { await enter(uid); return val("select horsegpt.pro_visit_save($1, $2, $3, $4)", [pg, id, { horse_id: h, found: "Sound", plan: "Rest", work: ["Exam"], charge_cents: 9000, ...p }, done]); };
const sendIt = async (uid, id) => { await enter(uid); return val("select horsegpt.pro_visit_send($1)", [id]); };
const move = async (uid, s, why, qty, { id = randomUUID(), h = null, w = null } = {}) => { await enter(uid); return Number(await val("select horsegpt.pro_stock_move($1, $2, $3, $4, $5, null, $6)", [s, id, why, qty, h, w])); };

await check("a finished visit moves the shoeing cycle on, and saving twice from a weak signal is one visit", async () => {
  const { owner, pg } = await office("farrier"), h = await row(owner, pg, { cycle_days: 35 }), id = randomUUID();
  await visit(owner, pg, h, { id, visited_on: "2026-01-01" }); await visit(owner, pg, h, { id, visited_on: "2026-01-01" });
  same(Number(await val("select count(*) from horsegpt.pro_visits")), 1, "one visit");
  same((await db.query("select last_on::text, next_on::text from horsegpt.pro_horses")).rows, [{ last_on: "2026-01-01", next_on: "2026-02-05" }], "35 days on");
  await visit(owner, pg, h, { visited_on: "2025-11-01" }); same(await val("select next_on::text from horsegpt.pro_horses"), "2026-02-05", "an older visit written later doesn't move it back");
  const s = randomUUID(); for (let i = 0; i < 2; i++) await db.query("select horsegpt.pro_stop_save($1, $2, $3)", [pg, s, { day: "2026-02-05", horse_ids: [h] }]);
  await db.query("select horsegpt.pro_stop_mark($1, 'done')", [s]); same((await db.query("select status, done_at is not null as done from horsegpt.pro_stops")).rows, [{ status: "done", done: true }], "one stop, done");
});

await check("nobody outside the office reads or writes any of it", async () => {
  const { owner, pg } = await office(), h = await row(owner, pg), v = await visit(owner, pg, h); await enter(owner);
  const stock = await val("select horsegpt.pro_stock_save($1, null, $2)", [pg, { name: "Sedative", controlled: true }]);
  const { owner: other, pg: pg2 } = await office(); await asOwner(); const a = await member();
  for (const u of [a, other]) {
    await enter(u);
    for (const t of ["pro_horses", "pro_stops", "pro_visits", "pro_papers", "pro_stock", "pro_stock_moves", "pro_consents"]) same(Number(await val(`select count(*) from horsegpt.${t}`)), 0, t);
    for (const [sql, args] of [["select horsegpt.pro_horse_save($1, null, '{\"name\":\"X\"}')", [pg]], ["select * from horsegpt.pro_horse_list($1)", [pg]], ["select horsegpt.pro_visit_send($1)", [v]], ["select horsegpt.pro_stock_move($1, null, 'got', 5)", [stock]], ["select horsegpt.pro_board($1)", [pg]], ["select horsegpt.pro_visit_paid($1, current_date)", [v]]]) await mustFail(sql, args, /HG_NOT_YOURS/);
    await mustFail("select horsegpt.pro_visit_file($1)", [v], /permission denied/);
  }
  await enter(other); await mustFail("select horsegpt.pro_visit_save($1, $2, $3)", [pg2, null, { horse_id: h }], /HG_NOT_FOUND/);
  const mine = await row(other, pg2); await mustFail("select horsegpt.pro_visit_save($1, $2, $3)", [pg2, v, { horse_id: mine }], /HG_NOT_YOURS/);
});

await check("a record lands on the owner's horse only after the owner says yes, and never after a no", async () => {
  const { owner: vet, pg } = await office(); await asOwner(); const [rancher, stranger] = [await member(), await member()]; const a = await horse(rancher, "Sample Mare"), h = await row(vet, pg, { animal_id: a });
  const v = await visit(vet, pg, h, { next_on: "2027-01-01", owner_said: "Off her feed" });
  same(await sendIt(vet, v), "asked", "asks first");
  const filed = async () => { await enter(rancher); return (await db.query("select title, created_by, next_due_on::text as due, details->>'notes' as notes from horsegpt.care_records where animal_id = $1", [a])).rows; };
  same(await filed(), [], "nothing yet");
  const mine = (await db.query("select * from horsegpt.pro_consents_mine()")).rows; same([mine.length, mine[0].horse, mine[0].waiting.length], [1, "Sample Mare", 1], "the owner reads it first");
  for (const u of [vet, stranger]) { await enter(u); await mustFail("select horsegpt.pro_consent_answer($1, true)", [mine[0].id], /HG_NOT_YOURS/); }
  await enter(rancher); same(await val("select horsegpt.pro_consent_answer($1, true)", [mine[0].id]), 1, "filed one");
  const r = (await filed())[0]; same([r.created_by, r.due, r.notes.includes("Sound"), r.notes.includes("Off her feed")], [rancher, "2027-01-01", true, false], "in the owner's name, without the office's private words");
  same(await sendIt(vet, await visit(vet, pg, h)), "yes", "the yes covers the next one"); same((await filed()).length, 2, "two");
  same(await sendIt(vet, v), "yes", "sending again"); same((await filed()).length, 2, "still two");
  await enter(vet); await mustFail("select horsegpt.pro_visit_save($1, $2, $3)", [pg, v, { horse_id: h, found: "Changed" }], /HG_ALREADY_SENT/);
  await asOwner(); await db.query("update horsegpt.pro_consents set ends_on = current_date - 1"); same(await sendIt(vet, await visit(vet, pg, h)), "asked", "an old yes runs out");
  await enter(rancher); await db.query("select horsegpt.pro_consent_answer($1, false)", [mine[0].id]); same((await filed()).length, 2, "a no files nothing");
  await enter(vet); await mustFail("select horsegpt.pro_visit_send($1)", [await visit(vet, pg, h)], /HG_OWNER_SAID_NO/);
});

await check("a horse sold since then asks its new owner, and a horse the office can't see can't be tied", async () => {
  const { owner: vet, pg } = await office(); await asOwner(); const [first, second] = [await member(), await member()]; const a = await horse(first), h = await row(vet, pg, { animal_id: a });
  await sendIt(vet, await visit(vet, pg, h)); await enter(first); const c = await val("select id from horsegpt.pro_consents"); await db.query("select horsegpt.pro_consent_answer($1, true)", [c]);
  await asOwner(); await db.query("select set_config('horsegpt.allow_transfer', 'on', true)"); await db.query("update horsegpt.animals set owner_id = $2 where id = $1", [a, second]);
  same(await sendIt(vet, await visit(vet, pg, h)), "asked", "the new owner is asked"); await enter(first); await mustFail("select horsegpt.pro_consent_answer($1, true)", [c], /HG_NOT_YOURS/);
  await enter(second); const hidden = await val("insert into horsegpt.animals (name, visibility) values ('Hidden', 'private') returning id"); await enter(vet); await mustFail("select horsegpt.pro_horse_save($1, null, $2)", [pg, { name: "X", animal_id: hidden }], /HG_NOT_FOUND/);
});

await check("the drug log balances, needs a horse or a witness, and no line is ever changed or removed", async () => {
  const { owner, pg } = await office(), h = await row(owner, pg); await enter(owner);
  const s = await val("select horsegpt.pro_stock_save($1, null, $2)", [pg, { name: "Sedative", unit: "ml", lot: "L1", controlled: true }]);
  same(await move(owner, s, "got", 50), 50, "in"); const id = randomUUID(); same(await move(owner, s, "used", 2.5, { id, h }), 47.5, "used"); same(await move(owner, s, "used", 2.5, { id, h }), 47.5, "the same line twice counts once");
  await mustFail("select horsegpt.pro_stock_move($1, null, 'used', 1)", [s], /HG_LOG_HORSE/); await mustFail("select horsegpt.pro_stock_move($1, null, 'wasted', 1)", [s], /HG_LOG_WITNESS/);
  await mustFail("select horsegpt.pro_stock_move($1, null, 'used', 100, $2)", [s, h], /HG_NOT_ENOUGH/); same(await move(owner, s, "counted", 47, { w: "Sample Witness" }), 47, "a recount writes the difference");
  await mustFail("delete from horsegpt.pro_stock_moves", [], /permission denied/); await mustFail("update horsegpt.pro_stock_moves set qty = 1", [], /permission denied/);
  await asOwner(); await mustFail("update horsegpt.pro_stock_moves set qty = 1", [], /HG_LOG_LOCKED/); await mustFail("delete from horsegpt.pro_stock_moves", [], /HG_LOG_LOCKED/);
  await db.query("delete from horsegpt.pro_horses where id = $1", [h]); same(await val("select horse_name from horsegpt.pro_stock_moves where id = $1", [id]), "Sample Horse", "the name stays in the log");
  await enter(owner); await db.query("select horsegpt.pro_stock_save($1, $2, $3)", [pg, s, { name: "Sedative", controlled: false }]); same(await val("select controlled from horsegpt.pro_stock"), true, "can't be un-marked");
  await db.query("select horsegpt.pro_stock_save($1, $2, $3)", [pg, s, { name: "Other Name", lot: "L2" }]); same((await db.query("select distinct item from horsegpt.pro_stock_moves")).rows, [{ item: "Sedative, lot L1" }], "older lines keep the name and lot they were written with");
  await asOwner(); await db.query("update horsegpt.feature_flags set enabled = false where key = 'drug_log'"); await enter(owner); same((await db.query("select * from horsegpt.pro_stock_list($1)", [pg])).rows, [], "hidden while off");
  await asOwner(); await db.query("delete from horsegpt.profiles where id = $1", [pg]); same(Number(await val("select count(*) from horsegpt.pro_stock_moves")), 0, "closing the page takes its log with it");
});

await check("a record for an owner under 18 follows the message rule, and their linked parent reads and answers it", async () => {
  const { owner: vet, pg } = await office(); await asOwner(); const teen = await member({ is_18_plus: false, birth_date: birthDate(15) }), dad = await member(), other = await member(); const a = await horse(teen); await asOwner(); await db.query("update horsegpt.animals set audience = 'public' where id = $1", [a]);
  const h = await row(vet, pg, { animal_id: a }), v = await visit(vet, pg, h); await mustFail("select horsegpt.pro_visit_send($1)", [v], /HG_YOUNG_OWNER/);
  await asOwner(); await linkParent(dad, teen); await enter(vet); await mustFail("select horsegpt.pro_visit_send($1)", [v], /HG_YOUNG_OWNER/);
  await enter(teen); await db.query("insert into horsegpt.follows (target_kind, target_id) values ('member', $1)", [vet]); same(await sendIt(vet, v), "asked", "the teen follows the vet and has a parent here");
  await enter(other); same((await db.query("select * from horsegpt.pro_consents_mine()")).rows, [], "nobody else"); await enter(dad); const c = (await db.query("select id from horsegpt.pro_consents_mine()")).rows[0].id; same(Number(await val("select count(*) from horsegpt.notifications where kind = 'pro_record'")), 1, "the parent is told");
  same(await val("select horsegpt.pro_consent_answer($1, true)", [c]), 1, "and can say yes");
});

await check("a recount that matches what is on hand is a line in the log, with its witness", async () => {
  const { owner, pg } = await office(); const s = await val("select horsegpt.pro_stock_save($1, null, $2)", [pg, { name: "Sample drug", unit: "ml", controlled: true }]); await move(owner, s, "got", 10);
  const id = randomUUID(); same([await move(owner, s, "counted", 10, { id, w: "Sample Witness" }), await move(owner, s, "counted", 10, { id, w: "Sample Witness" })], [10, 10], "still ten");
  same((await db.query("select qty::float, left_after::float, witness from horsegpt.pro_stock_moves where why = 'counted'")).rows, [{ qty: 0, left_after: 10, witness: "Sample Witness" }], "one line");
  await mustFail("select horsegpt.pro_stock_move($1, $2, 'counted', 10)", [s, randomUUID()], /HG_LOG_WITNESS/); await enter(owner); await mustFail("select horsegpt.pro_stock_move($1, $2, 'got', 0)", [s, randomUUID()], /HG_BAD_AMOUNT/);
});

const due = async () => (await db.query("select last_on::text, next_on::text from horsegpt.pro_horses order by name")).rows.map((r) => [r.last_on, r.next_on]);

await check("days between visits in set-up work for every trade, and a visit without a due day leaves a later plan alone", async () => {
  const { owner, pg } = await office("dentist"), h = await row(owner, pg, { next_on: "2026-09-01" });
  same(await val("select cycle_days from horsegpt.pro_desks"), null, "a dentist has no set days until they type some"); await visit(owner, pg, h, { visited_on: "2026-03-01" }); same(await due(), [["2026-03-01", "2026-09-01"]], "the plan stays");
  await enter(owner); await db.query("select horsegpt.pro_desk_save($1, 'dentist', null, null, null, 180)", [pg]); await visit(owner, pg, h, { visited_on: "2026-09-01" }); same(await due(), [["2026-09-01", "2027-02-28"]], "180 days on");
  await enter(owner); await db.query("select horsegpt.pro_desk_save($1, 'dentist', null, null, null, null)", [pg]); await visit(owner, pg, h, { visited_on: "2027-02-28" }); same(await due(), [["2027-02-28", null]], "a day that has come is done with");
});

await check("correcting a finished visit moves the horse's day with it, and only when it should", async () => {
  const { owner, pg } = await office("farrier"), h = await row(owner, pg, { cycle_days: 35 }), other = await row(owner, pg, { name: "Second Horse" }), id = await visit(owner, pg, h, { visited_on: "2026-01-01" });
  const fix = (p, on = h) => visit(owner, pg, on, { id, finish: false, visited_on: "2026-01-01", next_on: "2026-02-05", ...p });
  await fix({ next_on: "2026-03-01" }); same(await due(), [["2026-01-01", "2026-03-01"], [null, null]], "due back corrected");
  await enter(owner); await row(owner, pg, { cycle_days: 35, last_on: "2026-01-01", next_on: "2026-04-01" }, h); await fix({ next_on: "2026-03-01", found: "Sound, again" }); same((await due())[0], ["2026-01-01", "2026-04-01"], "a word fixed leaves the day set by hand");
  await fix({ visited_on: "2026-01-03", next_on: "2026-02-07" }); same((await due())[0], ["2026-01-03", "2026-02-07"], "the wrong day corrected");
  await fix({ visited_on: "2026-01-03", next_on: "2026-02-07" }, other); same(await due(), [[null, null], ["2026-01-03", "2026-02-07"]], "it was another horse");
  const older = await visit(owner, pg, other, { visited_on: "2025-11-01" }); await visit(owner, pg, other, { id: older, finish: false, visited_on: "2025-11-01", next_on: "2027-01-01" }); same((await due())[1], ["2026-01-03", "2026-02-07"], "an older visit moves nothing");
  const draft = await visit(owner, pg, h, { finish: false, visited_on: "2026-05-01", next_on: "2026-06-01" }); same([Boolean(draft), (await due())[0]], [true, [null, null]], "a draft moves nothing");
});

await finish();
