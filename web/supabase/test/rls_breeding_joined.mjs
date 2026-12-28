// Breeding beside the apps before it (20261226220900): the shared merge guard keeps every app's lines, Download my data holds what Breeding keeps and nobody else's,
// and a contract's words stay hidden from a teen with no linked parent.
// Usage: DATABASE_URL=postgres://... node supabase/test/rls_breeding_joined.mjs
import { asOwner, check, db, finish } from "./harness/rls-harness.mjs";
import { YEAR, answer, ask, booked, enter, horse, parentOf, person, rows, said, same, stallion, teen, val } from "./harness/breeding-helpers.mjs";

const WORDS = "The made-up words of a sample breeding contract, long enough.";
const SEND = `select horsegpt.breeding_contract_send($1, '${WORDS}', 'Sample Signer')`;
const LIST = "select body, done_note, words_hidden, state, terms ->> 'mare' as mare, jsonb_array_length(signatures) as signed from horsegpt.breeding_contract_list($1)";
const mine = async (who) => { await enter(who); return val("select horsegpt.my_data_export()"); };
const unlink = async () => { await asOwner(); await db.query("update horsegpt_lockbox.guardian_links set ended_at = now()"); };
const count = async (table) => (await rows(`select 1 from horsegpt.${table}`)).length;

await check("the merge guard still names every home it did, and Breeding's five", async () => {
  await asOwner();
  const src = await val("select prosrc from pg_proc where oid = 'horsegpt.horse_merge_busy(uuid)'::regprocedure");
  const homes = [...src.matchAll(/select '(\w+)' where/g)].map((m) => m[1]);
  for (const home of ["stallion_details", "stallion_semen_log", "safety_checkins", "offer_bookings", "biz_workbooks", "biz_asks", "stallion_seasons", "breeding_rights", "breeding_contract_templates"]) same([home, homes.includes(home)], [home, true], "kept");
  same([homes.length, homes.filter((h) => h === "offspring_choices").length], [43, 2], "homes");
});

await check("a horse with a season, a right, contract wording or an offspring choice can't be merged away", async () => {
  const me = await person();
  const add = {
    stallion_seasons: (h) => db.query("insert into horsegpt.stallion_seasons (animal_id, season_year) values ($1, $2)", [h, YEAR]),
    breeding_rights: (h) => db.query("insert into horsegpt.breeding_rights (stallion_animal_id, holder_name, from_year) values ($1, 'Sample Holder', $2)", [h, YEAR]),
    breeding_contract_templates: async (h) => { await asOwner(); await db.query("insert into horsegpt.breeding_contract_templates (stallion_animal_id, body) values ($1, $2)", [h, WORDS]); },
    offspring_choices: async (h) => { const foal = await horse(me, "Sample Foal", "colt"); await asOwner(); await db.query("insert into horsegpt.offspring_choices (parent_animal_id, foal_animal_id, choice) values ($1, $2, 'shown')", [h, foal]); },
  };
  for (const [home, put] of Object.entries(add)) {
    const h = await horse(me, "Sample Oak Reign", "stallion"); await put(h); await asOwner();
    same(await val("select horsegpt.horse_merge_busy($1)", [h]), home, home);
  }
});

await check("a contract's words leave a teen whose parent is no longer linked, and come back with one", async () => {
  const [stud, girl] = [await person(), await teen()]; const mom = await parentOf(girl);
  const id = await ask(girl, await stallion(stud), await horse(girl, "Sample Elm", "mare")); await answer(stud, id, "accepted");
  await val(SEND, [id]);
  const open = { body: WORDS, done_note: null, words_hidden: false, state: "sent", mare: "Sample Elm", signed: 1 };
  for (const who of [stud, girl, mom]) { await enter(who); same(await rows(LIST, [id]), [open], "both sides and the parent read it"); }
  await unlink(); await enter(girl);
  same(await rows(LIST, [id]), [{ ...open, body: null, words_hidden: true }], "hidden, but she knows it is there");
  same([await count("breeding_contracts"), await count("breeding_contract_signatures")], [0, 0], "nor straight from the table");
  same((await mine(girl)).breeding_contracts.map((c) => [c.state, "body" in c, "done_note" in c]), [["sent", false, false]], "nor in her download");
  await enter(stud); same(await rows(LIST, [id]), [open], "the other side still reads it");
  await enter(mom); same(await rows(LIST, [id]), [], "a parent no longer linked sees none");
  await asOwner(); await db.query("delete from horsegpt_lockbox.guardian_links"); await parentOf(girl);
  await enter(girl); same(await rows(LIST, [id]), [open], "back once a parent is linked");
});

await check("a teen's own stallion: the saved wording is hidden the same way", async () => {
  const [boy, her] = [await teen(), await person()]; const dad = await parentOf(boy);
  const him = await stallion(boy); const id = await ask(her, him, await horse(her, "Sample Ash", "mare")); await answer(boy, id, "accepted");
  await enter(dad); await val(SEND, [id]);
  await enter(boy); same([await val("select horsegpt.breeding_contract_words($1)", [him]), await count("breeding_contract_templates")], [WORDS, 1], "while a parent is linked");
  await unlink(); await enter(boy);
  same([(await val("select horsegpt.breeding_contract_words($1)", [him])).startsWith("BREEDING CONTRACT"), await count("breeding_contract_templates")], [true, 0], "the app's own starting words only");
  same((await mine(boy)).breeding_contract_templates, [], "download");
});

await check("strangers and signed-out visitors get no contract and no helper", async () => {
  const { stud, id } = await booked(); await enter(stud); await val(SEND, [id]);
  await enter(await person()); same(await rows(LIST, [id]), [], "stranger");
  same(await said("select horsegpt.breeding_my_data()"), "refused", "the download's own part is not a door");
  await asOwner(); await db.query("set local role anon"); same(await said(LIST, [id]), "refused", "signed out");
});

await check("Download my data: both sides get their breeding, a stranger gets none of it", async () => {
  const { stud, mareOwner, him, id } = await booked(); const friend = await person();
  await enter(stud); await val(SEND, [id]);
  await db.query("insert into horsegpt.breeding_rights (stallion_animal_id, holder_name, from_year) values ($1, 'Sample Holder', $2)", [him, YEAR]);
  await db.query("insert into horsegpt.stallion_semen_log (owner_id, animal_id, entry_kind, on_date, straws) values ($1, $2, 'collection', current_date, 4)", [stud, him]);
  await db.query("insert into horsegpt.stallionrow_tanks (owner_id, stallion_id, tank_label, straw_count) values ($1, $2, 'Tank A', 12)", [stud, him]);
  await enter(mareOwner);
  await db.query("update horsegpt.breedings set notes = 'My own plan', status = 'bred', bred_dates = array[current_date] where id = $1", [id]);
  await val("select horsegpt.semen_order_ask($1, 'fresh_cooled', 1, current_date + 2, 'Sample Clinic', '1 Made Up Road, Sampleton')", [id]);
  await val("select horsegpt.foal_alarm_raise($1, 'Waxing up')", [id]);
  await rows("select * from horsegpt.foal_device($1, true)", [id]);
  await asOwner(); await db.query("insert into horsegpt.foal_watch_people (breeding_id, user_id, added_by) values ($1, $2, $3)", [id, friend, mareOwner]);
  const [hers, his, helper, none] = [await mine(mareOwner), await mine(stud), await mine(friend), await mine(await person())];
  const sizes = (x) => ["breedings", "breeding_contracts", "semen_orders", "stallion_seasons", "breeding_rights", "stallion_details", "stallion_semen_log", "stallionrow_tanks", "breeding_contract_templates", "foal_alarms", "foal_devices", "foal_watch_people"].map((k) => x[k].length);
  same(sizes(hers), [1, 1, 1, 0, 0, 0, 0, 0, 0, 1, 1, 1], "the mare's owner");
  same(sizes(his), [1, 1, 1, 1, 1, 1, 1, 1, 1, 0, 0, 0], "the stallion's owner");
  same(sizes(helper), [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1], "a watcher gets only that they are on it");
  same(sizes(none), Array(12).fill(0), "a stranger");
  same([hers.breedings[0].notes, "notes" in his.breedings[0]], ["My own plan", false], "her note is hers");
  same(["token" in hers.foal_devices[0], hers.breeding_contracts[0].signatures.length, hers.breeding_contracts[0].body], [false, 1, WORDS], "no device code; the contract whole");
  const text = JSON.stringify([his.breedings, his.breeding_contracts, his.semen_orders, his.stallion_seasons, his.breeding_rights]);
  for (const other of [mareOwner, friend]) same(text.includes(other), false, "another member's id");
});

await check("Download my data: a parent who signs for their child gets that contract, and the other side sees the child as initials", async () => {
  const [stud, girl] = [await person(), await teen()]; const mom = await parentOf(girl);
  const id = await ask(girl, await stallion(stud), await horse(girl, "Sample Elm", "mare")); await answer(stud, id, "accepted");
  await enter(stud); await val(SEND, [id]);
  same((await mine(mom)).breeding_contracts, [], "not hers before she signs");
  const [c] = await rows("select id from horsegpt.breeding_contract_list($1)", [id]);
  await val("select horsegpt.breeding_contract_sign($1, 'Sample Parent')", [c.id]);
  same((await mine(mom)).breeding_contracts.map((x) => [x.id, x.state, x.body, x.signatures.some((s) => s.typed_name === "Sample Parent" && s.for_minor)]), [[c.id, "signed", WORDS, true]], "the one she signed");
  same((await mine(await person())).breeding_contracts, [], "a stranger");
  const his = await mine(stud); await asOwner();
  const [full, safe] = [await val("select horsegpt.display_name($1)", [girl]), await val("select horsegpt.display_name_safe($1)", [girl])];
  same([full === safe, his.breedings[0].written_by], [false, safe], "initials, as on the screens");
});

await finish();
