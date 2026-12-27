// FarmFund, papers: who reads and changes an application, a loss and its photos, the dates they put on the calendar, and the programs only an admin changes.
import { as, check, db, finish, mustFail } from "./harness/rls-harness.mjs";
import { asOwner, cnt, eq, join, one, rows, world } from "./harness/barn_care-helpers.mjs";

const program = async (key) => (await one(`select id from horsegpt.fund_programs where program_key = $1`, [key])).id;
const apply = async (o, id = null) => (await one(`select horsegpt.fund_application_save($1, $2) id`, [id, JSON.stringify(o)])).id;
const lose = async (o, id = null) => (await one(`select horsegpt.fund_loss_save($1, $2) id`, [id, JSON.stringify({ kind: "livestock", cause: "lightning", happened_on: "2026-06-10", what: "Two mares under the oak", ...o })])).id;
const dates = (table) => rows(`select e.title, e.barn_id is not null barn, (select count(*)::int from horsegpt.event_reminders r where r.event_id = e.id) reminders from horsegpt.calendar_events e where e.source_table = $1 and e.status = 'open' order by e.title`, [table]);
const set = async (table, key, value) => { await asOwner(); await db.query(`update horsegpt.${table} set ${table === "feature_flags" ? "enabled" : "value"} = $2 where key = $1`, [key, table === "feature_flags" ? value : JSON.stringify(value)]); };
const ALL = `select (select count(*) from horsegpt.fund_applications) + (select count(*) from horsegpt.fund_application_items) + (select count(*) from horsegpt.fund_losses) + (select count(*) from horsegpt.fund_loss_photos) + (select count(*) from horsegpt.fund_checks) n`;
const nextYear = async () => (await one(`select (current_date + 200)::text d`)).d;

await check("an application starts with its program's papers, moves along and only its keeper reads it", async () => {
  const w = await world();
  await as("authenticated", w.O.id);
  const p = await program("fsa_operating"), due = await nextYear();
  const id = await apply({ program_id: p, due_on: due });
  eq(await one(`select name, status, parts <@ array['owns','year','land'] and cardinality(parts) = 3 parts from horsegpt.fund_applications where id = $1`, [id]), { name: "Direct operating loan", status: "gathering", parts: true }, "started");
  eq(await cnt(`select count(*) n from horsegpt.fund_application_items where application_id = $1`, [id]), 5, "its papers");
  eq(await dates("fund_applications"), [{ title: "Last day: Direct operating loan", barn: false, reminders: 1 }], "on the calendar");
  const paper = (await one(`select horsegpt.fund_paper_add($1, ' Tax return ') id`, [id])).id;
  await db.query(`select horsegpt.fund_paper_tick($1, true)`, [paper]);
  eq(await one(`select label, done, position from horsegpt.fund_application_items where id = $1`, [paper]), { label: "Tax return", done: true, position: 6 }, "a paper of their own");
  await db.query(`select horsegpt.fund_packet_set($1, 'Cedar Draw', 'Hay went up', '{year}')`, [id]);
  await mustFail(`select horsegpt.fund_packet_set($1, 'x', 'y', '{spaceship}')`, [id], /check constraint/);
  await mustFail(`insert into horsegpt.fund_applications (name) values ('x')`, [], /permission denied/);
  await mustFail(`update horsegpt.fund_applications set name = 'x'`, [], /permission denied/);
  for (const who of [w.X, w.S, w.M]) {
    await as("authenticated", who.id);
    eq(await cnt(ALL), 0, "nobody else reads it");
    await mustFail(`select horsegpt.fund_application_save($1, '{"name":"Mine"}')`, [id], /HG_NOT_FOUND/);
    await mustFail(`select horsegpt.fund_packet_set($1, 'x', 'y', '{}')`, [id], /HG_NOT_FOUND/);
    await mustFail(`select horsegpt.fund_paper_add($1, 'x')`, [id], /HG_NOT_FOUND/);
    await mustFail(`select horsegpt.fund_paper_tick($1, false)`, [paper], /HG_NOT_FOUND/);
    await mustFail(`select horsegpt.fund_paper_drop($1)`, [paper], /HG_NOT_FOUND/);
    await mustFail(`select horsegpt.fund_application_drop($1)`, [id], /HG_NOT_FOUND/);
  }
  await as("anon");
  await mustFail(`select horsegpt.fund_application_save(null, '{"name":"x"}')`, [], /permission denied/);
  await mustFail(`select * from horsegpt.fund_programs`, [], /permission denied/);
  await as("authenticated", w.O.id);
  await apply({ name: "Operating loan 2027", status: "sent", due_on: due, asked_cents: 500000 }, id);
  eq(await one(`select name, status, sent_on = current_date sent, asked_cents::int asked from horsegpt.fund_applications where id = $1`, [id]), { name: "Operating loan 2027", status: "sent", sent: true, asked: 500000 }, "sent today");
  eq(await dates("fund_applications"), [], "a sent one has no last day");
  await mustFail(`select horsegpt.fund_application_save($1, '{"name":"x","status":"spaceship"}')`, [id], /check constraint/);
  await db.query(`select horsegpt.fund_paper_drop($1)`, [paper]);
  await db.query(`select horsegpt.fund_application_drop($1)`, [id]);
  eq(await cnt(ALL), 0, "gone with its papers");
});

await check("a barn's papers are for the people who handle its money, and leave with nobody", async () => {
  const w = await world();
  await as("authenticated", w.S.id);
  await mustFail(`select horsegpt.fund_application_save(null, $1)`, [JSON.stringify({ name: "x", barn_id: w.barn })], /HG_NOT_ALLOWED/);
  await mustFail(`select horsegpt.fund_loss_save(null, $1)`, [JSON.stringify({ kind: "feed", cause: "flood", happened_on: "2026-01-02", what: "x", barn_id: w.barn })], /HG_NOT_ALLOWED/);
  await asOwner();
  await db.query(`update horsegpt.barn_members set can_see_money = true where barn_id = $1 and user_id = $2`, [w.barn, w.M.id]);
  await as("authenticated", w.M.id);
  const a = await apply({ name: "Barn roof grant", barn_id: w.barn, due_on: await nextYear() });
  const l = await lose({ barn_id: w.barn, program_id: await program("usda_lip"), happened_on: (await one(`select current_date::text d`)).d });
  const photo = (await one(`select horsegpt.fund_photo_add($1, $2, 'oak.jpg') id`, [l, `${w.M.id}/losses/oak.jpg`])).id;
  await as("authenticated", w.O.id);
  eq(await cnt(ALL), 3, "the owner reads them");
  await as("authenticated", w.S.id);
  eq(await cnt(ALL), 0, "staff without money access don't");
  eq(await dates("fund_applications"), [], "nor its date");
  await asOwner();
  await db.query(`update horsegpt.barn_members set removed_at = now() where barn_id = $1 and user_id = $2`, [w.barn, w.M.id]);
  eq((await rows(`select distinct r.user_id from horsegpt.event_reminders r join horsegpt.calendar_events e on e.id = r.event_id where e.source_table like 'fund_%' and e.status = 'open'`)).map((r) => r.user_id), [w.O.id], "the owner is reminded now");
  await as("authenticated", w.M.id);
  eq(await cnt(ALL), 0, "the one who left reads nothing");
  eq([await dates("fund_applications"), await dates("fund_losses")], [[], []], "nor its dates");
  await mustFail(`select horsegpt.fund_photo_drop($1)`, [photo], /HG_NOT_FOUND/);
  await asOwner();
  await db.query(`delete from auth.users where id = $1`, [w.M.id]);
  eq(await rows(`select created_by from horsegpt.fund_applications where id = $1 union all select created_by from horsegpt.fund_losses where id = $2 union all select created_by from horsegpt.fund_loss_photos where id = $3`, [a, l, photo]), [{ created_by: w.O.id }, { created_by: w.O.id }, { created_by: w.O.id }], "the barn keeps them");
  eq((await dates("fund_applications")).length + (await dates("fund_losses")).length, 2, "and their dates");
});

await check("a loss sets its own last day, takes a horse the member may pick, and only their own loss photos", async () => {
  const w = await world();
  await as("authenticated", w.O.id);
  const lip = await program("usda_lip"), today = (await one(`select current_date::text d`)).d;
  const id = await lose({ program_id: lip, animal_id: w.dash, happened_on: today, how_many: 2, worth_cents: 900000 });
  eq(await dates("fund_losses"), [{ title: "Last day to report a loss: Livestock Indemnity Program (LIP)", barn: false, reminders: 1 }], "its last day");
  eq(await cnt(`select count(*) n from horsegpt.calendar_events where source_table = 'fund_losses' and extract(year from starts_at) = extract(year from current_date) + 1`), 1, "in the year after the loss");
  await lose({ program_id: lip, happened_on: today, told_on: today }, id);
  eq(await dates("fund_losses"), [], "nothing left to remember once the office was told");
  await mustFail(`select horsegpt.fund_loss_save(null, '{"kind":"spaceship","cause":"flood","happened_on":"2026-01-02","what":"x"}')`, [], /HG_BAD_KIND/);
  await mustFail(`select horsegpt.fund_loss_save(null, '{"kind":"feed","cause":"spaceship","happened_on":"2026-01-02","what":"x"}')`, [], /HG_BAD_CAUSE/);
  await mustFail(`select horsegpt.fund_loss_save(null, '{"kind":"feed","cause":"flood","happened_on":"2099-01-02","what":"x"}')`, [], /HG_BAD_DATES/);
  await mustFail(`select horsegpt.fund_loss_save(null, $1)`, [JSON.stringify({ kind: "feed", cause: "flood", happened_on: "2026-01-02", what: "x", program_id: await program("fsa_operating") })], /HG_NOT_FOUND/);
  await mustFail(`select horsegpt.fund_photo_add($1, $2, 'x')`, [id, `${w.X.id}/losses/x.jpg`], /HG_NOT_ALLOWED/);
  await mustFail(`select horsegpt.fund_photo_add($1, $2, 'x')`, [id, `${w.O.id}/receipts/x.jpg`], /HG_NOT_ALLOWED/);
  for (const bad of ["../receipts/x.jpg", "%2e%2e/receipts/x.jpg", "%2E./receipts/x.jpg", "a%2fx.jpg", "./x.jpg", "a\\x.jpg", "a\nx.jpg", ""]) await mustFail(`select horsegpt.fund_photo_add($1, $2, 'x')`, [id, `${w.O.id}/losses/${bad}`], /HG_NOT_ALLOWED/);
  await asOwner();
  await mustFail(`insert into horsegpt.fund_loss_photos (loss_id, created_by, file_path, file_name) values ($1, $2, $3, 'x')`, [id, w.O.id, `${w.O.id}/losses/%2e%2e/x.jpg`], /fund_loss_photos_plain_path/);
  await as("authenticated", w.O.id);
  await db.query(`select horsegpt.fund_photo_add($1, $2, '')`, [id, `${w.O.id}/losses/x.jpg`]);
  await set("system_settings", "farmfund_photos_max", 1);
  await as("authenticated", w.O.id);
  await mustFail(`select horsegpt.fund_photo_add($1, $2, 'x')`, [id, `${w.O.id}/losses/y.jpg`], /HG_TOO_MANY/);
  await as("authenticated", w.X.id);
  await mustFail(`select horsegpt.fund_loss_save(null, $1)`, [JSON.stringify({ kind: "livestock", cause: "flood", happened_on: "2026-01-02", what: "x", animal_id: w.dash })], /HG_NOT_FOUND/);
  await mustFail(`select horsegpt.fund_loss_drop($1)`, [id], /HG_NOT_FOUND/);
  await as("authenticated", w.O.id);
  await db.query(`select horsegpt.fund_loss_drop($1)`, [id]);
  eq(await cnt(ALL), 0, "gone with its photos");
});

await check("a loss's photo opens for everyone who handles those books, stays while the loss holds it, and only the book's own horses go on a loss", async () => {
  const w = await world();
  await asOwner();
  await db.query(`update horsegpt.barn_members set can_see_money = true where barn_id = $1 and user_id = $2`, [w.barn, w.M.id]);
  await db.query(`insert into horsegpt.barn_horses (barn_id, animal_id) values ($1, $2) on conflict do nothing`, [w.barn, w.dash]);
  const open = (await one(`insert into horsegpt.animals (owner_id, name, visibility) values ($1, 'SAMPLE OPEN MARE', 'public') returning id`, [w.X.id])).id;
  const file = `${w.M.id}/losses/oak.jpg`, seen = () => cnt(`select count(*) n from storage.objects where bucket_id = 'records' and name = $1`, [file]);
  await as("authenticated", w.M.id);
  await db.query(`insert into storage.objects (bucket_id, name) values ('records', $1)`, [file]);
  const l = await lose({ barn_id: w.barn, animal_id: w.dash });
  await as("authenticated", w.O.id);
  eq(await seen(), 0, "not on a loss yet");
  await as("authenticated", w.M.id);
  const photo = (await one(`select horsegpt.fund_photo_add($1, $2, 'oak.jpg') id`, [l, file])).id;
  for (const horse of [w.rio, open]) {
    await mustFail(`select horsegpt.fund_loss_save(null, $1)`, [JSON.stringify({ kind: "livestock", cause: "flood", happened_on: "2026-01-02", what: "x", barn_id: w.barn, animal_id: horse })], /HG_NOT_FOUND/);
    await mustFail(`select horsegpt.fund_loss_save(null, $1)`, [JSON.stringify({ kind: "livestock", cause: "flood", happened_on: "2026-01-02", what: "x", animal_id: horse })], /HG_NOT_FOUND/);
  }
  await as("authenticated", w.O.id);
  eq(await seen(), 1, "the owner opens it");
  for (const who of [w.S, w.C, w.X]) { await as("authenticated", who.id); eq(await seen(), 0, "nobody else does"); }
  await asOwner();
  await db.query(`update horsegpt.barn_members set removed_at = now() where barn_id = $1 and user_id = $2`, [w.barn, w.M.id]);
  await as("authenticated", w.M.id);
  await db.query(`delete from storage.objects where bucket_id = 'records' and name = $1`, [file]);
  eq(await seen(), 1, "the one who left can't take it along");
  await as("authenticated", w.O.id);
  await db.query(`select horsegpt.fund_photo_drop($1)`, [photo]);
  eq(await seen(), 0, "off the loss, closed again");
  await as("authenticated", w.M.id);
  await db.query(`delete from storage.objects where bucket_id = 'records' and name = $1`, [file]);
  eq(await seen(), 0, "and theirs to delete");
});

await check("someone taken off the team can't rename, move, write over or delete a photo the barn's loss holds, and can again once it is off the loss", async () => {
  const w = await world();
  await asOwner();
  await db.query(`update horsegpt.barn_members set can_see_money = true where barn_id = $1 and user_id = $2`, [w.barn, w.M.id]);
  const file = `${w.M.id}/losses/oak.jpg`, moved = `${w.M.id}/losses/gone.jpg`, other = `${w.M.id}/receipts/own.jpg`;
  const put = (name) => db.query(`insert into storage.objects (bucket_id, name) values ('records', $1) returning id`, [name]);
  const rename = async (from, to) => (await db.query(`update storage.objects set name = $2 where bucket_id = 'records' and name = $1`, [from, to])).rowCount;
  const change = async (name) => (await db.query(`update storage.objects set owner = gen_random_uuid() where bucket_id = 'records' and name = $1`, [name])).rowCount;
  const drop = async (name) => (await db.query(`delete from storage.objects where bucket_id = 'records' and name = $1`, [name])).rowCount;
  await as("authenticated", w.M.id);
  const fileId = (await put(file)).rows[0].id; await put(other);
  const l = await lose({ barn_id: w.barn });
  const photo = (await one(`select horsegpt.fund_photo_add($1, $2, 'oak.jpg') id`, [l, file])).id;
  const tries = async (who) => {
    eq([await rename(file, moved), await rename(file, `${w.M.id}/receipts/oak.jpg`), await change(file), await drop(file)], [0, 0, 0, 0], `${who}: rename, move, change and delete`);
    // An upload that writes over a file is this same statement.
    await mustFail(`insert into storage.objects (id, bucket_id, name) values ($1, 'records', $2) on conflict (id) do update set owner = gen_random_uuid()`, [fileId, file], /row-level security/);
    await mustFail(`update storage.objects set name = $2 where bucket_id = 'records' and name = $1`, [other, file], /row-level security/);
  };
  await tries("still on the team");
  await asOwner();
  await db.query(`update horsegpt.barn_members set removed_at = now() where barn_id = $1 and user_id = $2`, [w.barn, w.M.id]);
  await as("authenticated", w.M.id);
  await tries("taken off the team");
  eq([await change(other), await rename(other, `${w.M.id}/receipts/new.jpg`)], [1, 1], "their other files are still theirs to change");
  await asOwner();
  eq(await one(`select name, owner from storage.objects where bucket_id = 'records' and name = $1`, [file]), { name: file, owner: null }, "the file is as it was");
  // The file itself gone, its place still can't be filled with another one by renaming.
  await db.query(`update storage.objects set name = $2 where bucket_id = 'records' and name = $1`, [file, `${w.O.id}/losses/away.jpg`]);
  await as("authenticated", w.M.id);
  await mustFail(`update storage.objects set name = $2 where bucket_id = 'records' and name = $1`, [`${w.M.id}/receipts/new.jpg`, file], /row-level security/);
  await asOwner();
  await db.query(`update storage.objects set name = $2 where bucket_id = 'records' and name = $1`, [`${w.O.id}/losses/away.jpg`, file]);
  await as("authenticated", w.O.id);
  await db.query(`select horsegpt.fund_photo_drop($1)`, [photo]);
  await as("authenticated", w.M.id);
  eq([await rename(file, moved), await drop(moved)], [1, 1], "off the loss, theirs again");
});

await check("a loss keeps a horse since sold and a program since switched off, with their names, for the people who handle it", async () => {
  const w = await world();
  await as("authenticated", w.O.id);
  const lip = await program("usda_lip"), elap = await program("usda_elap"), today = (await one(`select current_date::text d`)).d;
  const id = await lose({ program_id: lip, animal_id: w.dash, happened_on: today });
  const kept = () => rows(`select program_key k from horsegpt.fund_programs_kept()`), names = (who, barn = null) => rows(`select animal_id a, name from horsegpt.fund_horse_names($1, $2)`, [who, barn]);
  eq([await kept(), await names(w.O.id)], [[], [{ a: w.dash, name: "SAMPLE BRISK ARROW" }]], "on the list, nothing to keep");
  await asOwner();
  await db.query(`update horsegpt.fund_programs set active = false where id = any($1::uuid[])`, [[lip, elap]]);
  await db.query(`select set_config('horsegpt.allow_transfer', 'on', true)`);
  await db.query(`update horsegpt.animals set owner_id = $2 where id = $1`, [w.dash, w.X.id]);
  await db.query(`select set_config('horsegpt.allow_transfer', 'off', true)`);
  await as("authenticated", w.O.id);
  eq([await kept(), await names(w.O.id)], [[{ k: "usda_lip" }], [{ a: w.dash, name: "SAMPLE BRISK ARROW" }]], "only the one on the loss, and the horse's name");
  await lose({ program_id: lip, animal_id: w.dash, happened_on: today, what: "Changed words" }, id);
  eq(await one(`select what, program_id = $2 p, animal_id = $3 h from horsegpt.fund_losses where id = $1`, [id, lip, w.dash]), { what: "Changed words", p: true, h: true }, "a change keeps both");
  eq((await dates("fund_losses")).length, 1, "and its last day");
  for (const who of [w.X, w.S, w.M]) { await as("authenticated", who.id); eq([await kept(), await names(w.O.id)], [[], []], "nobody else is told"); }
  await as("authenticated", w.S.id);
  eq(await names(w.O.id, w.barn), [], "nor by asking for the barn's");
  await as("anon");
  await mustFail(`select * from horsegpt.fund_programs_kept()`, [], /permission denied/);
  await mustFail(`select * from horsegpt.fund_horse_names($1, null)`, [w.O.id], /permission denied/);
});

for (const ownerFirst of [true, false]) await check(`a barn's owner and helper deleted in one step, ${ownerFirst ? "owner" : "helper"} first: the handover skips an owner who is already gone`, async () => {
  const w = await world();
  await asOwner();
  await db.query(`update horsegpt.barn_members set can_see_money = true where barn_id = $1 and user_id = $2`, [w.barn, w.M.id]);
  await as("authenticated", w.M.id);
  const a = await apply({ name: "Barn roof", barn_id: w.barn, due_on: await nextYear() }), l = await lose({ barn_id: w.barn });
  await db.query(`select horsegpt.fund_photo_add($1, $2, 'oak.jpg')`, [l, `${w.M.id}/losses/oak.jpg`]);
  await db.query(`select horsegpt.fund_loan_save(null, $1)`, [JSON.stringify({ name: "Barn loan", barn_id: w.barn, owed_cents: 100000, payments: 2, next_on: await nextYear() })]);
  await asOwner();
  // The team list itself stops this delete too (it did before this app): its rows go first here, so only this app's part is tried.
  await db.query(`delete from horsegpt.barn_members where barn_id = $1`, [w.barn]);
  const pair = ownerFirst ? [w.O.id, w.M.id] : [w.M.id, w.O.id];
  await db.query(`with gone as (select id from unnest($1::uuid[]) with ordinality u (id, n) order by n) delete from auth.users u using gone where u.id = gone.id`, [pair]);
  await db.query(`set constraints all immediate`);
  eq(await cnt(`select count(*) n from auth.users where id = any($1::uuid[])`, [pair]), 0, "both went");
  eq(await cnt(`select (select count(*) from horsegpt.fund_applications where id = $1) + (select count(*) from horsegpt.fund_losses where id = $2) + (select count(*) from horsegpt.fund_loans where barn_id = $3) n`, [a, l, w.barn]), 0, "and the barn's papers with the barn");
});

await check("two copies of a horse put together: the loss goes with the horse, and comes back when they are taken apart", async () => {
  const w = await world();
  await as("authenticated", w.O.id);
  const copy = async () => (await one(`insert into horsegpt.animals (name, visibility) values ('SAMPLE TWO COPIES', 'private') returning id`)).id;
  const kept = await copy(), extra = await copy();
  const id = await lose({ animal_id: extra }), horseOf = async () => (await one(`select animal_id from horsegpt.fund_losses where id = $1`, [id])).animal_id;
  const merge = (await one(`select horsegpt.horse_merge($1, $2) r`, [kept, extra])).r;
  eq(await horseOf(), kept, "went with the horse");
  await db.query(`select horsegpt.horse_unmerge($1)`, [merge.id]);
  eq(await horseOf(), extra, "came back");
});

await check("answers are private and keep only yes or no to questions the program has", async () => {
  const w = await world();
  await as("authenticated", w.O.id);
  const p = await program("fsa_operating");
  await db.query(`select horsegpt.fund_check_save($1, '{"runs":"yes","credit":"maybe","spaceship":"yes"}')`, [p]);
  eq((await one(`select answers from horsegpt.fund_checks where program_id = $1`, [p])).answers, { runs: "yes" }, "kept");
  await db.query(`select horsegpt.fund_check_save($1, '{"runs":"no"}')`, [p]);
  eq((await rows(`select answers from horsegpt.fund_checks`)).map((r) => r.answers), [{ runs: "no" }], "one row, changed");
  await as("authenticated", w.AD.id);
  eq(await cnt(`select count(*) n from horsegpt.fund_checks`), 0, "not even an admin reads them");
});

await check("only an admin changes a program, with a record of it, and a hidden one leaves the list", async () => {
  const w = await world();
  const p = await program("fsa_operating").catch(() => null);
  await as("authenticated", w.O.id);
  const id = p ?? await program("fsa_operating");
  await mustFail(`select horsegpt.admin_fund_program($1, '{"active":false}', 'x')`, [id], /Only an admin/);
  await as("authenticated", w.AD.id);
  await mustFail(`select horsegpt.admin_fund_program($1, '{"questions":[{"key":"a","ask":"x"}]}', 'x')`, [id], /HG_BAD_QUESTION/);
  await mustFail(`select horsegpt.admin_fund_program($1, '{"due_month":2,"due_day":31}', 'x')`, [id], /HG_BAD_DAY/);
  await mustFail(`select horsegpt.admin_fund_program($1, '{"link":"javascript:alert(1)"}', 'x')`, [id], /check constraint/);
  await db.query(`select horsegpt.admin_fund_program($1, '{"active":false,"program_key":"other"}', 'Closed for the year')`, [id]);
  eq(await one(`select program_key, active from horsegpt.fund_programs where id = $1`, [id]), { program_key: "fsa_operating", active: false }, "hidden, same key");
  await db.query(`select horsegpt.admin_fund_program(null, '{"program_key":"tx_grant","name":"Sample grant","agency":"Sample office","kind":"cost_share","summary":"x","link":"https://example.com","source_url":"https://example.com","states":["TX"]}', 'New')`);
  await asOwner();
  eq(await cnt(`select count(*) n from horsegpt.audit_log where action = 'fund_program.save'`), 2, "both on record");
  await as("authenticated", w.O.id);
  eq(await cnt(`select count(*) n from horsegpt.fund_programs where id = $1`, [id]), 0, "members don't see it");
  await mustFail(`select horsegpt.fund_application_save(null, $1)`, [JSON.stringify({ program_id: id })], /HG_NOT_FOUND/);
});

await check("switched off, nothing new is saved and what is there stays; limits come from Admin", async () => {
  const w = await world();
  await as("authenticated", w.O.id);
  const id = await apply({ name: "One" });
  for (const name of ["2", "3", "4", "5"]) await apply({ name });
  await set("system_settings", "farmfund_applications_max", 5);
  await as("authenticated", w.O.id);
  await mustFail(`select horsegpt.fund_application_save(null, '{"name":"Two"}')`, [], /HG_TOO_MANY/);
  await set("feature_flags", "app_farmfund", false);
  await as("authenticated", w.O.id);
  await mustFail(`select horsegpt.fund_application_save($1, '{"name":"Two"}')`, [id], /HG_OFF/);
  await mustFail(`select horsegpt.fund_loss_save(null, '{"kind":"feed","cause":"flood","happened_on":"2026-01-02","what":"x"}')`, [], /HG_OFF/);
  eq(await cnt(ALL), 5, "still there");
});

await finish();
