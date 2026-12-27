// Handing an entry over when a teen is on one side, an entry the office brings back in, and the class rules after a change (migrations 20261225180500 and 180600).
// Usage: DATABASE_URL=postgres://... node supabase/test/rls_events_handover.mjs
import { as, asOwner, check, db, finish, mustFail } from "./harness/rls-harness.mjs";
import { member } from "./harness/screen_gaps-helpers.mjs";
import { birthDate, linkParent, member as person } from "./harness/profiles_social-helpers.mjs";
import { enter, follow, must, one, rows, show, signIn } from "./harness/events-helpers.mjs";

const line = (s, horse, more = {}) => ({ class_id: s.cls, horse_name: horse, rider_name: "Sample Rider", ...more });
const rules = async (s, set) => { await asOwner(); await db.query(`update horsegpt.classes set ${set} where id = $1`, [s.cls]); };
const send = async (who, s, lines) => { await signIn(who); return (await one(...enter(s.event, lines))).ids; };
const scratch = async (who, id) => { await signIn(who); await db.query(`update horsegpt.entries set status = 'scratched' where id = $1`, [id]); };
const close = async (s) => { await asOwner(); await db.query(`update horsegpt.events set entries_close_at = now() - interval '1 hour' where id = $1`, [s.event]); };
const ask = (id, kind, p = {}) => [`select horsegpt.entry_request($1, $2, $3) r`, [id, kind, JSON.stringify(p)]];
const answer = (id, yes, p = {}) => [`select horsegpt.entry_request_answer($1, $2, $3) r`, [id, yes, JSON.stringify(p)]];
const request = async (kind) => { await asOwner(); return one(`select * from horsegpt.entry_requests where kind = $1 and status in ('asked', 'agreed')`, [kind]); };
const owed = async (who, s) => { await signIn(who); const o = await one(`select * from horsegpt.my_event_owed($1)`, [s.event]); return [Number(o.total_cents), Number(o.paid_cents)]; };
const same = (a, b, why) => must(JSON.stringify(a) === JSON.stringify(b), `${why}: ${JSON.stringify(a)} is not ${JSON.stringify(b)}`);
const card = async (who, s, cents, ref) => { await as("service_role"); await db.query(`select horsegpt.record_event_payment($1, $2, $3, $4, 'usd', $5)`, [`cs_test_${ref}`, s.event, who, cents, `pi_${ref}`]); };
const take = (s, who, cents, how = "cash_in") => [`select horsegpt.office_take_payment($1, $2, $3, $4) id`, [s.event, who, cents, how]];
const listed = async (who, s) => { await signIn(who); return (await rows(`select * from horsegpt.entry_requests_list($1) where kind = 'pass'`, [s.event]))[0]; };
const teenager = async () => { await asOwner(); return person({ is_18_plus: false, birth_date: birthDate(15) }); };
const mine = { horse_name: "call me later", rider_name: "write me back", reg_number: "555 0100", note: "a note back" };
for (const [who, adultGives] of [["an adult hands to a teen", true], ["a teen hands to an adult", false]]) for (const teenFollows of [true, false]) {
  await check(`${who} without a linked parent (${teenFollows ? "the teen" : "only the adult"} follows): no words pass between them, the office still reads the names`, async () => {
    const s = await show(); const [adult, teen] = [await member(), await teenager()];
    await (teenFollows ? follow(teen, adult) : follow(adult, teen));
    const [from, to] = adultGives ? [adult, teen] : [teen, adult];
    const [id] = await send(from, s, [line(s, "text me tonight", { notes: "text me privately" })]);
    await db.query(`update horsegpt.entries set division_pick = 'call 555 0100' where id = $1`, [id]); // no screen writes it, but a member can
    await close(s);
    for (const yes of [false, true]) { // asking again after a no is no way around it
      await signIn(from);
      must((await one(...ask(id, "pass", { to_user: to, reason: "a private note", reg_number: "555 0199" }))).r === "asked_no_note", "says the note stayed behind");
      const r = await request("pass");
      must(r.reason === null && r.to_reg_number === null, "nothing typed is kept");
      const got = await listed(to, s);
      must(got.reason === null && got.horse_name === null, `the other person reads none of it: ${JSON.stringify(got)}`);
      must((await one(...answer(r.id, yes, mine))).r === (yes ? "agreed" : "no"), "answered");
      const back = await listed(from, s);
      must(back.answer === null && back.to_horse === null, `and nothing comes back: ${JSON.stringify(back)}`);
      for (const col of ["to_horse", "to_rider", "to_reg_number", "to_rider_age"]) await mustFail(`select ${col} from horsegpt.entry_requests`, [], /permission denied/);
    }
    const office = await listed(s.owner, s);
    must(office.to_horse === mine.horse_name && office.horse_name === "text me tonight", "the office reads the names");
    const open = await request("pass");
    await signIn(s.owner); must((await one(...answer(open.id, true))).r === "yes", "done");
    must((await listed(from, s)).horse_name === null, "still not after it is done");
    must((await listed(to, s)).horse_name === mine.horse_name, "the new person reads their own");
    const left = await one(`select notes, division_pick from horsegpt.entries where id = $1`, [id]);
    must(left.notes === null && left.division_pick === null, `the first person's words to the office stay behind: ${JSON.stringify(left)}`);
  });
}
await check("with a linked parent and a follow, or between adults, the note goes along both ways", async () => {
  const s = await show(); const [adult, teen, parent, other] = [await member(), await teenager(), await member(), await member()];
  await asOwner(); await linkParent(parent, teen);
  await follow(teen, adult); await follow(other, adult);
  for (const to of [teen, other]) {
    const [id] = await send(adult, s, [line(s, "One", { rider_name: `Rider ${to}` })]);
    await signIn(adult); must((await one(...ask(id, "pass", { to_user: to, reason: "She is sore" }))).r === "asked", "asked");
    must((await listed(to, s)).reason === "She is sore", "read");
    const r = await request("pass");
    await signIn(to); await db.query(...answer(r.id, false, { note: "No room" }));
    await signIn(adult); must((await one(`select answer from horsegpt.entry_requests where id = $1`, [r.id])).answer === "No room", "answered");
  }
});
await check("an entry brought back in keeps no money ask, and money given back never counts as paid", async () => {
  const s = await show(); const a = await member();
  const put = async (id, status) => { await signIn(s.owner); await db.query(`update horsegpt.entries set status = $2 where id = $1`, [id, status]); };
  const [x, y] = await send(a, s, [line(s, "Card"), line(s, "Cash")]);
  await card(a, s, 5000, "back");
  await signIn(s.owner); await db.query(...take(s, a, 5000));
  for (const [id, kind, status] of [[x, "credit", "entered"], [y, "refund", "checked_in"]]) {
    await scratch(a, id); await signIn(a); await db.query(...ask(id, kind));
    const r = await request(kind);
    await put(id, status);
    await signIn(s.owner); await mustFail(...answer(r.id, true), /HG_NOT_FOUND/);
    await asOwner();
    must((await one(`select status from horsegpt.entry_requests where id = $1`, [r.id])).status === "taken_back", "closed");
    await db.query(`update horsegpt.entry_requests set status = 'asked' where id = $1`, [r.id]); // even one still open is refused
    await signIn(s.owner); await mustFail(...answer(r.id, true), /HG_BACK_IN/);
    await asOwner(); await db.query(`update horsegpt.entry_requests set status = 'taken_back' where id = $1`, [r.id]);
  }
  must((await rows(`select 1 from horsegpt.event_credits`)).length === 0, "no credit");
  same(await owed(a, s), [10000, 10000], "in, and paid once");
  // the other order: the credit is given, then the office brings the entry back in
  const [z] = await send(a, s, [line(s, "Later")]);
  await put(z, "paid"); await scratch(a, z); await signIn(a); await db.query(...ask(z, "credit"));
  const r = await request("credit");
  await signIn(s.owner); await db.query(...answer(r.id, true));
  await put(z, "checked_in");
  same(await owed(a, s), [15000, 10000], "they hold the credit, so the entry is owed again");
});
await check("an entry already paid by card counts its fee once when the office marks it paid again", async () => {
  const s = await show(); const [a, b, c, d] = [await member(), await member(), await member(), await member()];
  const put = async (id, status) => { await signIn(s.owner); await db.query(`update horsegpt.entries set status = $2 where id = $1`, [id, status]); };
  const how = async (id) => { await asOwner(); return (await one(`select paid_how from horsegpt.entries where id = $1`, [id])).paid_how; };
  const [x] = await send(a, s, [line(s, "Card")]);
  await card(a, s, 5000, "again");
  await scratch(a, x); await put(x, "paid");
  same(await owed(a, s), [5000, 5000], "brought back in as paid");
  must(await how(x) === "card", "still on the card, so a refund can go back there");
  for (const first of ["entered", "checked_in"]) { await scratch(a, x); await put(x, first); await put(x, "paid"); same(await owed(a, s), [5000, 5000], `back in as ${first}, then paid`); }
  await scratch(a, x); const [y] = await send(a, s, [line(s, "Second")]);
  await put(y, "paid"); same(await owed(a, s), [5000, 5000], "the card money moves to a new entry");
  await put(x, "paid"); same(await owed(a, s), [10000, 10000], "and can't cover both: the office took money for the other");
  must(await how(x) === "office" && await how(y) === "card", "one on each");
  // money the office really took still counts, also after a scratch
  const [z] = await send(b, s, [line(s, "Cash")]);
  await put(z, "paid"); same(await owed(b, s), [5000, 5000], "cash");
  await scratch(b, z); await put(z, "paid"); same(await owed(b, s), [5000, 5000], "cash, back in");
  // the card payment was given back in full, so paid means new money
  const [w] = await send(c, s, [line(s, "Gone")]);
  await card(c, s, 5000, "gone"); await scratch(c, w);
  await as("service_role"); await db.query(`select horsegpt.refund_event_payment('pi_gone')`);
  await put(w, "paid"); same(await owed(c, s), [5000, 5000], "new money, once"); must(await how(w) === "office", "from the office");
  // the member holds credit for it, so paid means new money
  const [v] = await send(d, s, [line(s, "Credit")]);
  await card(d, s, 5000, "credit"); await scratch(d, v); await signIn(d); await db.query(...ask(v, "credit"));
  const r = await request("credit"); await signIn(s.owner); await db.query(...answer(r.id, true));
  await put(v, "paid"); same(await owed(d, s), [5000, 5000], "paid again, once"); must(await how(v) === "office", "from the office");
});
await check("an entry whose money once went back, and was then paid again, counts its fee once", async () => {
  const s = await show(); const [a, b, c] = [await member(), await member(), await member()];
  const put = async (id, status) => { await signIn(s.owner); await db.query(`update horsegpt.entries set status = $2 where id = $1`, [id, status]); };
  const credited = async (who, id) => { await scratch(who, id); await signIn(who); await db.query(...ask(id, "credit")); const r = await request("credit"); await signIn(s.owner); await db.query(...answer(r.id, true)); };
  const [x] = await send(a, s, [line(s, "Credit used")]);
  await card(a, s, 5000, "used"); await credited(a, x); await put(x, "entered");
  await signIn(a); await db.query(`select horsegpt.event_credit_use($1)`, [s.event]);
  await put(x, "checked_in"); await put(x, "paid");
  same(await owed(a, s), [5000, 5000], "paid with the credit");
  const [y] = await send(b, s, [line(s, "Second card")]);
  await card(b, s, 5000, "one"); await credited(b, y); await put(y, "entered"); await card(b, s, 5000, "two");
  await scratch(b, y); await put(y, "paid");
  same(await owed(b, s), [5000, 5000], "paid by card a second time");
  // they still hold the credit, and the rest of their card money paid for something else: paid means the office took new money
  const [z] = await send(c, s, [line(s, "Credit kept")]);
  await asOwner();
  const extra = await one(`insert into horsegpt.event_extras (event_id, kind, label, price_cents) values ($1, 'other', 'Sample extra', 5000) returning id`, [s.event]);
  await db.query(`insert into horsegpt.entry_extras (event_id, entrant_id, event_extra_id, qty) values ($1, $2, $3, 1)`, [s.event, c, extra.id]);
  await card(c, s, 10000, "both"); await credited(c, z); await put(z, "paid");
  same(await owed(c, s), [10000, 10000], "the office's money counts");
});
await check("something else still unpaid doesn't turn a card-paid entry into office money", async () => {
  const s = await show(); const a = await member();
  const [x] = await send(a, s, [line(s, "Card")]);
  await card(a, s, 5000, "stall"); await scratch(a, x);
  await send(a, s, [line(s, "Not paid yet")]);
  await signIn(s.owner); await db.query(`update horsegpt.entries set status = 'paid' where id = $1`, [x]);
  same(await owed(a, s), [10000, 5000], "one paid, one still owed");
});
await check("a hand-over keeps the new person's own yes to the rules, and the class rules hold", async () => {
  const s = await show({ ev: { entry_terms: "Helmets on." } }); const [a, b] = [await member(), await member()];
  await follow(a, b);
  await rules(s, "max_horses_per_rider = 1");
  await signIn(a); const [id] = (await one(...enter(s.event, [line(s, "One")], true))).ids;
  await asOwner(); await db.query(`update horsegpt.entries set terms_agreed_at = now() - interval '9 days' where id = $1`, [id]);
  await signIn(b); const [own] = (await one(...enter(s.event, [line(s, "Theirs", { rider_name: "Rider B" })], true))).ids;
  await signIn(a); await db.query(...ask(id, "pass", { to_user: b }));
  const r = await request("pass");
  await signIn(b);
  await mustFail(...answer(r.id, true, { horse_name: "Second", rider_name: " rider b", agreed: true }), /HG_MAX_HORSES: 1/);
  await rules(s, "max_horses_per_rider = null"); await signIn(b);
  await mustFail(...answer(r.id, true, { horse_name: "theirs", rider_name: "Rider B", agreed: true }), /HG_ALREADY_IN/);
  must((await one(...answer(r.id, true, { horse_name: "Second", rider_name: "Rider B", agreed: true }))).r === "yes", "taken");
  await asOwner();
  must((await one(`select terms_agreed_at > now() - interval '1 day' ok from horsegpt.entries where id = $1`, [id])).ok, "their own time");
  await signIn(b);
  await mustFail(...ask(own, "horse", { horse_name: "SECOND" }), /HG_ALREADY_IN/);
});
await check("in an age class a new rider's age is checked, and a note or a name is not a new horse", async () => {
  const s = await show(); const a = await member();
  const [id] = await send(a, s, [line(s, "One")]);
  await rules(s, "min_age = 10, max_age = 17, registered_only = true");
  await signIn(a);
  await db.query(`update horsegpt.entries set rider_name = rider_name, notes = 'Late' where id = $1`, [id]);
  await mustFail(`update horsegpt.entries set rider_name = 'Someone Else' where id = $1`, [id], /HG_RIDER_AGE_MISSING/);
  await mustFail(`update horsegpt.entries set rider_name = 'Someone Else', rider_age = 30 where id = $1`, [id], /HG_RIDER_AGE:/);
  await db.query(`update horsegpt.entries set rider_name = 'Someone Else', rider_age = 12 where id = $1`, [id]);
  await mustFail(...ask(id, "horse", { horse_name: "Two" }), /HG_NOT_REGISTERED/);
});
await finish();
