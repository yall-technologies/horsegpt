// Stallion bookings, contracts, certificates and semen orders: each side does only its own part, strangers see nothing, and a minor's papers are signed by the linked parent.
// Usage: DATABASE_URL=postgres://... node supabase/test/rls_breeding_bookings.mjs
import { asOwner, check, db, finish } from "./harness/rls-harness.mjs";
import { ASK, YEAR, answer, ask, booked, booking, enter, horse, parentOf, person, rows, said, same, setting, stallion, teen, tie, val } from "./harness/breeding-helpers.mjs";

const ANSWER = "select horsegpt.breeding_booking_answer($1, $2, $3)";
const SEND = "select horsegpt.breeding_contract_send($1, 'The made-up words of a sample breeding contract, long enough.', 'Sample Signer')";
const SIGN = "select horsegpt.breeding_contract_sign($1, 'Sample Signer')";
const ORDER = "select horsegpt.semen_order_ask($1, $2, $3, current_date + 2, 'Sample Clinic', '1 Made Up Road, Sampleton', null, $4)";
const MOVE = "select horsegpt.semen_order_move($1, $2, $3)";
const seen = async (who, id) => { await enter(who); return (await rows("select id from horsegpt.breedings where id = $1", [id])).length; };

await check("a request waits, the stallion's side answers it, and a stranger sees and answers nothing", async () => {
  const [stud, her, stranger] = [await person(), await person(), await person()];
  const him = await stallion(stud);
  const id = await ask(her, him, await horse(her, "Sample Willow", "mare"), "She is easy to handle");
  const row = await booking(id);
  same([row.booking_state, row.status, Number(row.fee_cents)], ["waiting", "booked", 150000], "new request");
  same([await seen(stranger, id), await seen(her, id), await seen(stud, id)], [0, 1, 1], "who reads it");
  await enter(stranger);
  same([await said(ANSWER, [id, "accepted", null]), (await rows("select * from horsegpt.breeding_bookings()")).length], ["HG_NOT_FOUND", 0], "stranger");
  await enter(her);
  same(await said(ANSWER, [id, "accepted", null]), "HG_NOT_FOUND", "the asker can't accept her own request");
  same(await answer(stud, id, "accepted", "See you in March"), "accepted", "answer");
  same(await said(ANSWER, [id, "accepted", null]), "HG_DONE", "answered twice");
});

await check("nobody writes an answer, a rebreed or a fee by hand", async () => {
  const { mareOwner, stud, id } = await booked();
  await enter(mareOwner);
  for (const set of ["booking_state = 'waitlisted'", "answered_at = null", "asked_at = null", "rebreed_of = null"]) same(await said(`update horsegpt.breedings set ${set} where id = $1`, [id]), "refused", set);
  for (const set of ["fee_cents = 1", "fee_paid_cents = 150000", `season_year = ${YEAR + 1}`]) same(await said(`update horsegpt.breedings set ${set} where id = $1`, [id]), "HG_NOT_ALLOWED", set);
  same(await said("update horsegpt.breedings set bred_dates = array[current_date], status = 'bred' where id = $1", [id]), "worked", "her own part");
  await enter(stud);
  same(await said("update horsegpt.breedings set fee_paid_cents = 150000 where id = $1", [id]), "worked", "the stallion's side marks it paid");
  same(await said("insert into horsegpt.breedings (season_year, stallion_animal_id, mare_name, booking_state) select season_year, stallion_animal_id, 'Sample', 'accepted' from horsegpt.breedings where id = $1", [id]), "refused", "a made-up answer");
});

await check("a full season keeps a waiting list, a closed one refuses, and a stranger's own note can't fill it", async () => {
  const [stud, a, b] = [await person(), await person(), await person()];
  const him = await stallion(stud, { places: 1 });
  const [mareA, mareB] = [await horse(a, "Sample Ash", "mare"), await horse(b, "Sample Birch", "mare")];
  await enter(b);
  await db.query("insert into horsegpt.breedings (season_year, mare_animal_id, stallion_animal_id) values ($1, $2, $3)", [YEAR, mareB, him]);
  same(await val("select horsegpt.stallion_places_left($1, $2)", [him, YEAR]), 1, "a typed breeding takes no place");
  const [one, two] = [await ask(a, him, mareA), await ask(b, him, mareB)];
  await answer(stud, one, "accepted");
  same(await said(ANSWER, [two, "accepted", null]), "HG_FULL", "past the last place");
  await answer(stud, two, "waitlisted");
  const c = await person();
  same((await booking(await ask(c, him, await horse(c, "Sample Cedar", "mare")))).booking_state, "waitlisted", "asked when full");
  await enter(stud);
  await db.query("update horsegpt.stallion_seasons set is_open = false where animal_id = $1", [him]);
  await enter(a);
  same(await said(ASK, [him, null, YEAR, null]), "HG_BAD_MARE", "no mare named");
  same(await said(ASK, [him, await horse(a, "Sample Elm", "mare"), YEAR, null]), "HG_CLOSED", "closed season");
});

await check("instant booking answers itself, unless Admin turned it off", async () => {
  const [stud, her] = [await person(), await person()];
  const him = await stallion(stud, { details: "instant_booking = true" });
  same((await booking(await ask(her, him, await horse(her, "Sample Ash", "mare")))).booking_state, "accepted", "instant");
  await setting("booking_instant_on", false);
  same((await booking(await ask(her, him, await horse(her, "Sample Elm", "mare")))).booking_state, "waiting", "switched off");
});

await check("one mare can't be asked for twice, someone else's mare is refused, and a day's requests have a limit", async () => {
  const [stud, her, other] = [await person(), await person(), await person()];
  const him = await stallion(stud); const mare = await horse(her, "Sample Ash", "mare"); const theirs = await horse(other, "Sample Elm", "mare");
  const id = await ask(her, him, mare);
  same([await said(ASK, [him, mare, YEAR, null]), await said(ASK, [him, theirs, YEAR, null])], ["HG_TWICE", "HG_NOT_FOUND"], "refusals");
  await db.query("select horsegpt.breeding_booking_withdraw($1)", [id]);
  same([(await booking(id)).booking_state, (await booking(id)).status], ["withdrawn", "cancelled"], "taken back");
  await enter(her);
  same(await said("update horsegpt.breedings set status = 'bred' where id = $1", [id]), "HG_NOT_ALLOWED", "a closed request stays closed");
  await setting("stallion_bookings_per_day", 1);
  await enter(her);
  same(await said(ASK, [him, mare, YEAR, null]), "HG_RATE_LIMIT", "past the limit");
});

await check("a manager and the farm he stands at answer for him; the seasons are the manager's and the owner's", async () => {
  const [stud, manager, farm, stranger, her] = [await person(), await person(), await person(), await person(), await person()];
  const him = await stallion(stud); await tie(him, manager, "stallion_manager"); await tie(him, farm, "standing_location");
  const id = await ask(her, him, await horse(her, "Sample Ash", "mare"));
  same(await answer(farm, id, "waitlisted"), "waitlisted", "farm");
  same(await answer(manager, id, "accepted"), "accepted", "manager");
  same(await rows("select is_mine, can_edit, booked from horsegpt.my_stallions()"), [{ is_mine: false, can_edit: true, booked: 1 }], "manager's list");
  await enter(farm);
  same(await rows("select is_mine, can_edit from horsegpt.my_stallions()"), [{ is_mine: false, can_edit: false }], "farm's list");
  await enter(stranger);
  same([(await rows("select 1 from horsegpt.my_stallions()")).length, await said("insert into horsegpt.stallion_seasons (animal_id, season_year) values ($1, $2)", [him, YEAR + 1])], [0, "refused"], "stranger");
  same(await said("insert into horsegpt.breeding_rights (stallion_animal_id, holder_name, from_year) values ($1, 'Sample Holder', $2)", [him, YEAR]), "refused", "stranger's right");
  same((await rows("select 1 from horsegpt.breeding_rights")).length, 0, "rights are private");
  await enter(manager);
  const right = await val("insert into horsegpt.breeding_rights (stallion_animal_id, holder_name, from_year) values ($1, 'Sample Holder', $2) returning id", [him, YEAR]);
  const COUNT = "update horsegpt.breedings set breeding_right_id = $2 where id = $1";
  await enter(her); same(await said(COUNT, [id, right]), "HG_NOT_FOUND", "the mare's side counts herself on a right");
  await enter(manager); same(await said(COUNT, [id, right]), "worked", "the manager does");
});

const REBREED = "select horsegpt.breeding_rebreed($1, $2)";
/** Bred, with the fee marked paid by his side unless paid is false, then lost. */
async function lost(x, { paid = true, bred = true } = {}) {
  await enter(x.stud); if (paid) await db.query("update horsegpt.breedings set fee_paid_cents = fee_cents where id = $1", [x.id]);
  await enter(x.mareOwner); if (bred) await db.query("update horsegpt.breedings set bred_dates = array[current_date - 60], status = 'bred' where id = $1", [x.id]);
  await db.query("update horsegpt.breedings set status = 'lost' where id = $1", [x.id]);
}
const again = async (x, year) => { await enter(x.mareOwner); return booking(await val(REBREED, [x.id, year])); };

await check("a rebreed: bred, paid and guaranteed books itself, once; a note typed by hand never opens one", async () => {
  const x = await booked({ season: "live_foal = true" }); const { mareOwner, him, mare, id, stud } = x;
  await enter(mareOwner);
  same(await said(REBREED, [id, YEAR + 1]), "HG_NOT_LOST", "nothing lost yet");
  await lost(x);
  const row = await again(x, YEAR + 1);
  same([row.booking_state, Number(row.fee_cents), row.rebreed_of], ["accepted", 0, id], "rebreed");
  await enter(mareOwner);
  same(await said(REBREED, [id, YEAR + 1]), "HG_TWICE", "a second one");
  const typed = await val("insert into horsegpt.breedings (season_year, mare_animal_id, stallion_animal_id, status) values ($1, $2, $3, 'lost') returning id", [YEAR, mare, him]);
  same(await said(REBREED, [typed, YEAR]), "HG_NOT_BOOKED", "never booked");
  await enter(stud);
  same((await rows("select rebreed from horsegpt.breeding_bookings($1) where id = $2", [him, row.id]))[0]?.rebreed, true, "shown as a rebreed");
});

await check("a rebreed never bred, not paid, with no guarantee, or into a closed or full season waits for his side", async () => {
  const sure = { season: "live_foal = true" };
  for (const [what, options, how] of [["never bred", sure, { bred: false }], ["not paid", sure, { paid: false }], ["no guarantee", {}, {}]]) {
    const x = await booked(options); await lost(x, how);
    same([(await again(x, YEAR + 1)).booking_state, await val("select horsegpt.stallion_booked($1, $2, $2)", [x.him, YEAR + 1])], ["waiting", 0], what);
  }
  const closed = await booked(sure); await lost(closed); await enter(closed.stud);
  await db.query("insert into horsegpt.stallion_seasons (animal_id, season_year, is_open) values ($1, $2, false)", [closed.him, YEAR + 1]);
  same((await again(closed, YEAR + 1)).booking_state, "waiting", "closed");
  const full = await booked(sure); await lost(full); await enter(full.stud);
  await db.query("insert into horsegpt.stallion_seasons (animal_id, season_year, places) values ($1, $2, 0)", [full.him, YEAR + 1]);
  same(await said(REBREED, [full.id, YEAR + 1]), "HG_FULL", "his side past the last place");
  same((await again(full, YEAR + 1)).booking_state, "waitlisted", "full");
});

await check("a rebreed in the same season keeps her one place, asked for or booked at once", async () => {
  const COUNT = "select horsegpt.stallion_booked($1, $2, $2)";
  const paid = await booked({ places: 1, season: "live_foal = true" }); await lost(paid);
  same([(await again(paid, YEAR)).booking_state, await val(COUNT, [paid.him, YEAR])], ["accepted", 1], "at once");
  const unpaid = await booked({ places: 1, season: "live_foal = true" }); await lost(unpaid, { paid: false });
  const row = await again(unpaid, YEAR);
  same([row.booking_state, await answer(unpaid.stud, row.id, "accepted")], ["waiting", "accepted"], "his side answers");
  await asOwner(); same(await val(COUNT, [unpaid.him, YEAR]), 1, "still one place");
});

await check("naming somebody else's horse: a private or blocked one is refused, and a seen one gives no number, on paper or off", async () => {
  const [stud, victim, blocker] = [await person(), await person(), await person()]; const him = await stallion(stud);
  const [secret, open, closed] = [await horse(victim, "Sample Hidden", "mare", "private"), await horse(victim, "Sample Seen", "mare"), await horse(blocker, "Sample Shut", "mare")];
  await db.query("insert into horsegpt.blocks (blocked) values ($1)", [stud]);
  await asOwner();
  for (const a of [secret, open, him]) await db.query("insert into horsegpt_lockbox.animal_identifiers (animal_id, kind, value) values ($1, 'registration', 'S-7654321')", [a]);
  const TYPE = "insert into horsegpt.breedings (season_year, mare_animal_id, mare_name, stallion_animal_id, status, foaled_on) values ($1, $2, 'Typed Name', $3, 'foaled', current_date) returning id";
  await enter(stud);
  same([await said(TYPE, [YEAR, secret, him]), await said(TYPE, [YEAR, closed, him])], ["HG_NOT_FOUND", "HG_NOT_FOUND"], "private, and blocked");
  const id = await val(TYPE, [YEAR, open, him]);
  same(await rows("select mare, stallion from horsegpt.breeding_reg_numbers(array[$1]::uuid[])", [id]), [{ mare: null, stallion: "S-7654321" }], "his own only");
  await db.query("select horsegpt.breeding_certificate_sign($1, 'Sample Signer')", [id]);
  same(await val("select facts ->> 'mare_registry' from horsegpt.breeding_certificates where breeding_id = $1", [id]), null, "not on a certificate");
  same(await said("update horsegpt.breedings set mare_animal_id = $2 where id = $1", [id, secret]), "refused", "swapped later");
  const typed = await val("insert into horsegpt.breedings (season_year, mare_name, stallion_animal_id, status) values ($1, 'Typed Name', $2, 'lost') returning id", [YEAR, him]);
  same(await said("update horsegpt.breedings set mare_animal_id = $2 where id = $1", [typed, open]), "refused", "linked later to a mare that isn't mine");
  await db.query("update horsegpt.breedings set status = 'lost', foaled_on = null where id = $1", [id]);
  const second = await val(REBREED, [id, YEAR + 1]);
  same([(await booking(second)).booking_state, (await booking(second)).asked_at], [null, null], "his rebreed of a typed note is a typed note");
  await enter(stud); same(await val("select mare from horsegpt.breeding_reg_numbers(array[$1]::uuid[])", [second]), null, "and gives no number either");
});

await check("an empty answer is refused and changes nothing", async () => {
  const { stud, id } = await booked(); await enter(stud);
  same([await said(ANSWER, [id, null, null]), (await booking(id)).booking_state], ["HG_BAD_ANSWER", "accepted"], "empty");
});

await check("a linked parent follows and takes back a child's booking; notes between an adult and a teen are refused", async () => {
  const [stud, child] = [await person(), await teen()];
  const him = await stallion(stud); const mare = await horse(child, "Sample Ash", "mare");
  await enter(child);
  same(await said(ASK, [him, mare, YEAR, "Hello"]), "HG_YOUTH", "teen's note");
  const id = await ask(child, him, mare);
  await enter(stud);
  same([await said(ANSWER, [id, "accepted", "Call me"]), await val("select horsegpt.breeding_note_ok($1)", [id])], ["HG_YOUTH", false], "adult's note");
  same((await rows("select asker_minor from horsegpt.breeding_bookings()"))[0].asker_minor, true, "marked as a minor");
  const notParent = await person();
  same(await seen(notParent, id), 0, "someone else's parent");
  const parent = await parentOf(child);
  same(await seen(parent, id), 1, "the parent reads it");
  same(await said("select horsegpt.breeding_booking_withdraw($1)", [id]), "worked", "the parent takes it back");
});

await check("registration numbers show to a booking's two sides only, and never a registry's record id", async () => {
  const { stud, mareOwner, mare, id } = await booked();
  await asOwner();
  await db.query("insert into horsegpt_lockbox.animal_identifiers (animal_id, kind, value) values ($1, 'registration', 'S-1234567')", [mare]);
  await db.query("update horsegpt.breedings set mare_registry_id = 'record-99' where id = $1", [id]);
  const NUMBERS = "select mare from horsegpt.breeding_reg_numbers(array[$1]::uuid[])";
  for (const who of [stud, mareOwner]) { await enter(who); same(await val(NUMBERS, [id]), "S-1234567", "a side"); }
  await enter(await person());
  same([(await rows(NUMBERS, [id])).length, await said("select horsegpt.reg_number($1)", [mare])], [0, "refused"], "stranger");
});

await check("a contract: sent by the stallion's side, signed by the person who asked, fixed after that", async () => {
  const { stud, mareOwner, mare, id } = await booked();
  const helper = await person(); await tie(mare, helper, "care");
  await enter(mareOwner);
  same(await said(SEND, [id]), "HG_NOT_FOUND", "the mare's side can't send one");
  await enter(stud);
  const contract = await val(SEND, [id]);
  same([await said(SEND, [id]), await said(SIGN, [contract])], ["HG_TWICE", "HG_NOT_SIGNER"], "twice, and signing both sides");
  await enter(helper);
  same([await said(SIGN, [contract]), (await rows("select 1 from horsegpt.breeding_contracts")).length], ["HG_NOT_FOUND", 0], "a helper with a look only");
  await enter(mareOwner);
  same([await said(SIGN, [contract]), await said(SIGN, [contract])], ["worked", "HG_DONE"], "signed once");
  same((await rows("select side, words_mark = (select words_mark from horsegpt.breeding_contract_signatures where side = 'stallion') as same_words from horsegpt.breeding_contract_signatures order by side")), [{ side: "mare", same_words: true }, { side: "stallion", same_words: true }], "both signed the same words");
  for (const sql of ["update horsegpt.breeding_contracts set body = 'x'", "delete from horsegpt.breeding_contracts", "delete from horsegpt.breeding_contract_signatures"]) same(await said(sql), "refused", sql);
  same(await said("delete from horsegpt.breedings where id = $1", [id]), "HG_SIGNED", "a signed booking can't be deleted");
  same(await said("select horsegpt.breeding_contract_close($1)", [contract]), "HG_SIGNED", "closed while the booking stands");
  await enter(await person());
  same((await rows("select 1 from horsegpt.breeding_contract_signatures")).length + (await rows("select 1 from horsegpt.breeding_contract_templates")).length, 0, "stranger");
});

await check("a teen never signs a contract; the linked parent does, on either side", async () => {
  const [child, her] = [await teen(), await person()]; const parent = await parentOf(child);
  const him = await stallion(child);
  const id = await ask(her, him, await horse(her, "Sample Ash", "mare"));
  await answer(child, id, "accepted");
  same(await said(SEND, [id]), "HG_PARENT", "teen sends");
  await enter(parent);
  await db.query(SEND, [id]);
  same(await val("select for_minor from horsegpt.breeding_contract_signatures"), true, "signed for a minor");
  const [stud, girl] = [await person(), await teen()]; const mom = await parentOf(girl);
  const other = await ask(girl, await stallion(stud), await horse(girl, "Sample Elm", "mare"));
  await answer(stud, other, "accepted");
  const contract = await val(SEND, [other]);
  await enter(girl); same(await said(SIGN, [contract]), "HG_PARENT", "teen signs");
  await enter(parent); same(await said(SIGN, [contract]), "HG_NOT_FOUND", "another child's parent");
  await enter(mom); same(await said(SIGN, [contract]), "worked", "her parent signs");
});

await check("for an owner under 18 only the linked parent signs, never a manager: contract, paper note and certificate", async () => {
  const [child, manager, her] = [await teen(), await person(), await person()]; const parent = await parentOf(child);
  const him = await stallion(child); await tie(him, manager, "stallion_manager");
  const id = await ask(her, him, await horse(her, "Sample Ash", "mare")); await answer(manager, id, "accepted");
  const PAPER = "select horsegpt.breeding_contract_paper($1, 'Sample Signer')"; const CERTIFY = "select horsegpt.breeding_certificate_sign($1, 'Sample Signer')";
  const WHY = "select horsegpt.breeding_sign_block($1, true)";
  await db.query("update horsegpt.breedings set fee_paid_cents = fee_cents where id = $1", [id]);
  await enter(her); await db.query("update horsegpt.breedings set status = 'foaled', foaled_on = current_date where id = $1", [id]);
  await enter(manager); same([await val(WHY, [id]), await said(SEND, [id]), await said(PAPER, [id]), await said(CERTIFY, [id])], ["owner", "HG_PARENT", "HG_PARENT", "HG_PARENT"], "manager");
  await enter(child); same([await val(WHY, [id]), await said(PAPER, [id]), await said(CERTIFY, [id])], ["me", "HG_PARENT", "HG_PARENT"], "the teen");
  await enter(parent); same([await val(WHY, [id]), await said(PAPER, [id]), await said(CERTIFY, [id])], [null, "worked", "worked"], "the parent");
  same(await val("select for_minor from horsegpt.breeding_contract_signatures"), true, "marked as signed for a minor");
});

await check("no contract wording reaches a teen with no linked parent", async () => {
  const [stud, girl] = [await person(), await teen()];
  const id = await ask(girl, await stallion(stud), await horse(girl, "Sample Elm", "mare")); await answer(stud, id, "accepted");
  same([await val("select horsegpt.breeding_sign_block($1, true)", [id]), await said(SEND, [id])], ["no_parent", "HG_YOUTH"], "before a parent is linked");
  await enter(girl); same((await rows("select 1 from horsegpt.breeding_contracts")).length, 0, "nothing to read");
  await parentOf(girl); await enter(stud); same(await said(SEND, [id]), "worked", "after");
});

await check("a certificate waits for the foal and the fee, and only the stallion's side signs it", async () => {
  const { stud, mareOwner, id } = await booked(); const CERTIFY = "select horsegpt.breeding_certificate_sign($1, 'Sample Signer')";
  await enter(stud); same(await said(CERTIFY, [id]), "HG_NOT_FOALED", "no foal");
  await enter(mareOwner); await db.query("update horsegpt.breedings set status = 'foaled', foaled_on = current_date where id = $1", [id]);
  same(await said(CERTIFY, [id]), "HG_NOT_FOUND", "the mare's side");
  await enter(stud); same(await said(CERTIFY, [id]), "HG_NOT_PAID", "unpaid");
  await db.query("update horsegpt.breedings set fee_paid_cents = 150000 where id = $1", [id]);
  same([await said(CERTIFY, [id]), await said(CERTIFY, [id])], ["worked", "HG_TWICE"], "signed once");
  await enter(mareOwner); same(await val("select facts ? 'fee_cents' from horsegpt.breeding_certificates"), false, "no fee on it");
  await enter(await person()); same((await rows("select 1 from horsegpt.breeding_certificates")).length, 0, "stranger");
});

await check("semen orders: contract first, each side its own steps, and frozen stock can't go below zero", async () => {
  const { stud, mareOwner, him, id } = await booked({ details: "needs_contract = true" });
  await enter(mareOwner); same(await said(ORDER, [id, "frozen", 3, null]), "HG_CONTRACT", "before the contract");
  await enter(stud); await db.query("select horsegpt.breeding_contract_paper($1, 'Sample Signer')", [id]);
  await db.query("insert into horsegpt.stallion_semen_log (animal_id, entry_kind, on_date, straws) values ($1, 'collection', current_date, 4)", [him]);
  await enter(mareOwner);
  const [first, second] = [await val(ORDER, [id, "frozen", 3, null]), await val(ORDER, [id, "frozen", 3, null])];
  same([await said(MOVE, [first, "accepted", {}]), await val("select horsegpt.semen_stock($1)", [him])], ["HG_NOT_ALLOWED", null], "the mare's side");
  await enter(stud);
  for (const o of [first, second]) await db.query(MOVE, [o, "accepted", {}]);
  await db.query(MOVE, [first, "shipped", { courier: "Sample Air", tracking: "T1" }]);
  same([await val("select horsegpt.semen_stock($1)", [him]), await said(MOVE, [second, "shipped", {}])], [1, "HG_SHORT"], "stock");
  await enter(mareOwner);
  same([await said(MOVE, [first, "arrived", {}]), await said(MOVE, [first, "container_back", {}]), await said(MOVE, [second, "cancelled", {}])], ["worked", "HG_NOT_ALLOWED", "worked"], "her steps");
  await enter(await person());
  same([(await rows("select 1 from horsegpt.semen_orders")).length, (await rows("select 1 from horsegpt.my_semen_orders()")).length, await said(MOVE, [first, "container_back", {}]), await said(ORDER, [id, "frozen", 1, null])], [0, 0, "HG_NOT_FOUND", "HG_NOT_FOUND"], "stranger");
});

await check("the semen log: a manager and the standing farm write it under the owner, a stranger can't", async () => {
  const [stud, manager, stranger] = [await person(), await person(), await person()];
  const him = await stallion(stud); await tie(him, manager, "stallion_manager");
  const LOG = "insert into horsegpt.stallion_semen_log (owner_id, animal_id, entry_kind, on_date, straws) values ($1, $2, 'collection', current_date, 5)";
  await enter(manager);
  same([await said(LOG, [stud, him]), await said(LOG, [manager, him]), await val("select horsegpt.semen_stock($1)", [him])], ["worked", "refused", 5], "manager");
  await enter(stranger);
  same([await said(LOG, [stud, him]), (await rows("select 1 from horsegpt.stallion_semen_log")).length], ["refused", 0], "stranger");
});

await finish();
