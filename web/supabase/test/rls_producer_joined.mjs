// Where the Producer Office and Events and Entries touch the same things (20261226203900): the money sheet with refunds and credit, a copied show and later rounds
// with the class rules, one notice for one draw, a paired timer's runs, handed-over entries, and what a member's download holds.
// Usage: DATABASE_URL=postgres://... node supabase/test/rls_producer_joined.mjs
import { as, asOwner, check, db, finish, mustFail } from "./harness/rls-harness.mjs";
import { member } from "./harness/screen_gaps-helpers.mjs";
import { enter, flag, follow, must, one, rows, show, signIn } from "./harness/events-helpers.mjs";
import { crowd, enterAll, finalize, office, runAll, setClass, setEntry, staff } from "./harness/producer-helpers.mjs";

const same = (a, b, why) => must(JSON.stringify(a) === JSON.stringify(b), `${why}: ${JSON.stringify(a)} is not ${JSON.stringify(b)}`);
const line = (s, horse, more = {}) => ({ class_id: s.cls, horse_name: horse, rider_name: "Sample Rider", ...more });
const send = async (who, s, lines) => { await signIn(who); return (await one(...enter(s.event, lines))).ids; };
const card = async (who, s, cents, ref) => { await as("service_role"); await db.query(`select horsegpt.record_event_payment($1, $2, $3, $4, 'usd', $5)`, [`cs_test_${ref}`, s.event, who, cents, `pi_${ref}`]); };
const scratch = async (who, id) => { await signIn(who); await db.query(`update horsegpt.entries set status = 'scratched' where id = $1`, [id]); };
const ask = async (who, id, kind, p = {}) => { await signIn(who); return (await one(`select horsegpt.entry_request($1, $2, $3) r`, [id, kind, JSON.stringify(p)])).r; };
const request = async (entry) => { await asOwner(); return (await one(`select id from horsegpt.entry_requests where entry_id = $1 and status in ('asked', 'agreed')`, [entry])).id; };
const answer = async (who, id, p = {}) => { await signIn(who); return (await one(`select horsegpt.entry_request_answer($1, true, $2) r`, [id, JSON.stringify(p)])).r; };
/** The settlement's lines, as the office reads them. */
const sheet = async (s, ...lines) => { await signIn(s.owner); const got = new Map((await rows(`select * from horsegpt.event_settlement($1)`, [s.event])).map((r) => [r.line, Number(r.amount_cents)])); return lines.map((l) => got.get(l) ?? null); };
const today = async (s) => { await signIn(s.owner); const t = await one(`select * from horsegpt.producer_today() where event_id = $1`, [s.event]); return [Number(t.due_cents), Number(t.taken_cents)]; };
const LINES = ["fees", "refunds", "credits", "left_to_collect", "in_hand"];
const told = async (who, kinds) => { await asOwner(); return (await rows(`select kind from horsegpt.notifications where user_id = $1 and kind = any ($2) order by created_at, kind`, [who, kinds])).map((n) => n.kind); };
const DRAW = ["event_draw", "draw_posted"], NEXT = ["event_up_next", "on_deck"];
const round = async (s, p) => { await signIn(s.owner); return (await one(`select horsegpt.class_add_round($1, $2) id`, [s.cls, JSON.stringify(p)])).id; };
const showDay = async (s) => { await asOwner(); await db.query(`update horsegpt.events set starts_on = current_date where id = $1`, [s.event]); };
const draw = async (s, gap = 1) => { await signIn(s.owner); await db.query(`select horsegpt.producer_draw_class($1, $2)`, [s.cls, gap]); };
/** Pairs a timer to the class and sends one start and one finish for whoever is up. */
const timed = async (s, cls, seconds, ref) => {
  await signIn(s.owner);
  const key = s.key ?? (s.key = (await one(`select horsegpt.timer_pair($1, 'Sample timer', null, $2) k`, [s.event, cls])).k);
  await as("service_role");
  return one(`select * from horsegpt.timer_take($1, $2)`, [key, JSON.stringify([{ id: `${ref}-s`, kind: "start" }, { id: `${ref}-f`, kind: "finish", seconds }])]);
};

await check("a card refund the office said yes to leaves the money in hand, and is not counted twice when the card company reports it", async () => {
  const s = await show(); const [a, b] = [await member(), await member()];
  const [id] = await send(a, s, [line(s, "One")]); await send(b, s, [line(s, "Two")]);
  await card(a, s, 5000, "backA");
  same(await sheet(s, "fees", "card", "left_to_collect", "in_hand"), [10000, 5000, 5000, 5000], "before");
  await scratch(a, id); must(await ask(a, id, "refund") === "asked", "asked"); await answer(s.owner, await request(id));
  same(await sheet(s, ...LINES), [5000, 5000, 0, 5000, 0], "after the yes");
  same(await today(s), [5000, 0], "the day's list");
  await as("service_role"); await db.query(`select horsegpt.refund_event_payment('pi_backA')`);
  same(await sheet(s, ...LINES), [5000, 0, 0, 5000, 0], "after the card company's word");
});
await check("part card, part by hand: each part comes off once", async () => {
  const s = await show(); const a = await member();
  const [id] = await send(a, s, [line(s, "One")]);
  await signIn(s.owner); await db.query(`select horsegpt.office_take_payment($1, $2, 2000, 'cash_in')`, [s.event, a]);
  await card(a, s, 3000, "mixA");
  same(await sheet(s, "taken", "card", "left_to_collect", "in_hand"), [2000, 3000, 0, 5000], "money taken at the office counts once");
  await scratch(a, id); await ask(a, id, "refund"); await answer(s.owner, await request(id));
  same(await sheet(s, ...LINES), [0, 5000, 0, 0, 0], "all back");
});
await check("credit is the rider's money: it isn't money to collect here, nor at the show where it is used", async () => {
  const s = await show(); const [a, b] = [await member(), await member()];
  const [id] = await send(a, s, [line(s, "One")]); await send(b, s, [line(s, "Two")]);
  await card(a, s, 5000, "creditA");
  await scratch(a, id); await ask(a, id, "credit"); await answer(s.owner, await request(id));
  same(await sheet(s, ...LINES), [5000, 0, 5000, 5000, 5000], "the other rider still owes theirs, and the credit is still in hand");
  same(await today(s), [5000, 0], "the day's list");
  await signIn(s.owner);
  const e = await one(`insert into horsegpt.events (name, slug, kind, starts_on, venue, city, state, status) values ('Sample Creek Two', 'sample-two-' || left(gen_random_uuid()::text, 8), 'show', current_date + 25, 'Sample Creek Arena', 'Sampleton', 'TX', 'published') returning id`);
  const c = await one(`insert into horsegpt.classes (event_id, name, entry_fee_cents) values ($1, 'Open 4D', 5000) returning id`, [e.id]);
  const two = { owner: s.owner, event: e.id, cls: c.id };
  await send(a, two, [line(two, "One")]);
  await db.query(`select horsegpt.event_credit_use($1)`, [two.event]);
  same(await sheet(two, ...LINES), [5000, 0, -5000, 0, 0], "used at the next show");
  same(await today(two), [5000, 5000], "the day's list there");
});
await check("a copied show keeps the horse rules of its classes, indoors or out, and the ground", async () => {
  const s = await office({ registered_only: true, registry: "AQHA", min_horse_age: 3, max_horse_age: 5, min_age: 10, max_age: 17 });
  await db.query(`update horsegpt.events set cover = 'Indoor', ground = 'Sand' where id = $1`, [s.event]);
  const { id } = await one(`select horsegpt.event_copy($1, current_date + 60, 'Sample Creek Again') id`, [s.event]);
  const e = await one(`select e.cover, e.ground, c.registered_only, c.registry, c.min_horse_age, c.max_horse_age, c.min_age, c.max_age from horsegpt.events e join horsegpt.classes c on c.event_id = e.id where e.id = $1`, [id]);
  same(Object.values(e), ["Indoor", "Sand", true, "AQHA", 3, 5, 10, 17], "copied");
});
await check("a later go and a side pot keep the class's rules, and each entry its rider's age and horse's number", async () => {
  const s = await office({ registered_only: true, registry: "AQHA", min_horse_age: 3, max_horse_age: 9, min_age: 10, max_age: 17, needs_membership: "NBHA" });
  const [id] = await send(await member(), s, [line(s, "One", { rider_age: 12, horse_reg_number: "123456" })]);
  for (const as of ["next_go", "sidepot"]) {
    const cls = await round(s, { as });
    if (as === "sidepot") await db.query(`select horsegpt.class_ride_enter($1, $2)`, [cls, [id]]);
    same(Object.values(await one(`select registered_only, registry, min_horse_age, max_horse_age, min_age, max_age, needs_membership from horsegpt.classes where id = $1`, [cls])), [true, "AQHA", 3, 9, 10, 17, "NBHA"], `${as} rules`);
    same(Object.values(await one(`select rider_age, horse_reg_number, horse_registered from horsegpt.entries where class_id = $1`, [cls])), [12, "123456", true], `${as} entry`);
  }
});
await check("nobody enters a later round by themselves: the office puts them there", async () => {
  const s = await show(); const a = await member();
  await send(a, s, [line(s, "One")]);
  const go2 = await round(s, { as: "next_go" }), pot = await round(s, { as: "sidepot", fee_cents: 1000 });
  await signIn(a);
  await mustFail(...enter(s.event, [{ ...line(s, "Another"), class_id: go2 }]), /HG_ENTRIES_CLOSED/);
  await send(a, s, [{ ...line(s, "One"), class_id: pot }]);
});
await check("event notices on: one notice for one draw, and another only when the draw changed", async () => {
  const s = await show(); const [a, b] = [await member(), await member()];
  const ids = [...await send(a, s, [line(s, "One")]), ...await send(b, s, [line(s, "Two")])];
  await flag("event_alerts", true);
  await asOwner(); await db.query(`insert into horsegpt.notification_prefs (user_id, category, in_app, email) values ($1, 'reminders', false, false)`, [b]);
  await draw(s);
  same(await told(a, DRAW), ["event_draw"], "told by the first draw");
  await signIn(s.owner); await db.query(`select horsegpt.draw_tell($1)`, [s.cls]);
  same(await told(a, DRAW), ["event_draw"], "the button doesn't tell them twice");
  same(await told(b, DRAW), ["draw_posted"], "someone who gets no event reminders still hears from the office");
  await asOwner(); await db.query(`update horsegpt.event_notices set created_at = created_at - interval '1 hour'`); await db.query(`update horsegpt.notifications set created_at = created_at - interval '1 hour'`); await db.query(`update horsegpt.event_updates set created_at = created_at - interval '1 hour'`);
  await signIn(s.owner); await db.query(`select horsegpt.draw_move($1, 2)`, [ids[0]]); await db.query(`select horsegpt.draw_tell($1)`, [s.cls]);
  same(await told(a, DRAW), ["event_draw", "draw_posted"], "a changed draw is told again");
});
await check("event notices off: the office's button tells everyone", async () => {
  const s = await show(); const a = await member(); await send(a, s, [line(s, "One")]);
  await flag("event_alerts", false);
  await draw(s); same(await told(a, DRAW), [], "nothing by itself");
  await signIn(s.owner); await db.query(`select horsegpt.draw_tell($1)`, [s.cls]);
  same(await told(a, DRAW), ["draw_posted"], "told");
});
await check("one heads-up for one ride, whichever of the two is on", async () => {
  for (const on of [true, false]) {
    const s = await show(); await showDay(s); const who = [];
    for (let i = 0; i < 5; i++) { who.push(await member()); await send(who[i], s, [line(s, `Horse ${i}`, { rider_name: `Sample Rider ${i}` })]); }
    await flag("event_alerts", on); await draw(s);
    await asOwner(); const order = await rows(`select id, entrant_id from horsegpt.entries where class_id = $1 order by draw_position`, [s.cls]);
    await signIn(s.owner); await runAll(order.slice(0, 2).map((x) => x.id), [15, 16]);
    for (const x of order.slice(1)) must((await told(x.entrant_id, NEXT)).length <= 1, `told twice: ${JSON.stringify(await told(x.entrant_id, NEXT))}`);
    same(await told(order[3].entrant_id, NEXT), [on ? "event_up_next" : "on_deck"], "third in line hears once");
  }
  await flag("event_alerts", false);
});
await check("a run a paired timer saves takes the same steps as one saved by hand", async () => {
  const s = await show(); await showDay(s); const riders = [];
  for (let i = 0; i < 5; i++) { riders.push(await member()); await send(riders[i], s, [line(s, `Horse ${i}`, { rider_name: `Sample Rider ${i}` })]); }
  await draw(s);
  await asOwner(); const order = await rows(`select id, entrant_id from horsegpt.entries where class_id = $1 order by draw_position`, [s.cls]);
  same((await timed(s, s.cls, 15.5, "a")).saved, 1, "saved");
  same(await told(order[3].entrant_id, NEXT), ["on_deck"], "the rider who is close hears");
});
await check("a timer in a later go marks its round, and a run after the class was worked out asks for it to be worked out again", async () => {
  const s = await office({ payout_by: "rule", division_count: 1 }); await showDay(s);
  await enterAll(s, s.cls, crowd(2)); await draw(s);
  const go2 = await round(s, { as: "next_go" }); s.cls1 = s.cls; s.cls = go2; await draw(s);
  await timed(s, go2, 15.5, "r1");
  await asOwner(); same((await one(`select go_round::text g from horsegpt.results where class_id = $1`, [go2])).g, "2", "its round");
  await signIn(s.owner); await finalize(go2);
  await asOwner(); must(!(await one(`select needs_rework r from horsegpt.classes where id = $1`, [go2])).r, "worked out");
  await timed(s, go2, 15.1, "r2");
  await asOwner(); must((await one(`select needs_rework r from horsegpt.classes where id = $1`, [go2])).r, "a late run changes the placings");
});
await check("a timer can't write runs into a class that takes them from another one", async () => {
  const s = await office(); await showDay(s);
  const ids = await enterAll(s, s.cls, crowd(2)); const pot = await round(s, { as: "sidepot" });
  await db.query(`select horsegpt.class_ride_enter($1, $2)`, [pot, ids]);
  await db.query(`select horsegpt.producer_draw_class($1, 1)`, [pot]);
  const got = await timed(s, pot, 15.5, "p");
  must(got.saved === 0 && /another one/.test(got.problem ?? ""), JSON.stringify(got));
});
await check("another horse before the run goes with the rider into the later go and the side pot", async () => {
  const s = await show(); const a = await member();
  const [id] = await send(a, s, [line(s, "One")]);
  const go2 = await round(s, { as: "next_go" }), pot = await round(s, { as: "sidepot", fee_cents: 1000 });
  await db.query(`select horsegpt.class_ride_enter($1, $2)`, [pot, [id]]);
  must(await ask(a, id, "horse", { horse_name: "Two", reg_number: "777" }) === "done", "changed");
  await asOwner();
  same((await rows(`select horse_name h, horse_reg_number n from horsegpt.entries where class_id = any ($1)`, [[s.cls, go2, pot]])).map((x) => `${x.h} ${x.n}`), ["Two 777", "Two 777", "Two 777"], "all three");
});
await check("a handed-over entry takes its later go along, and waits while the old rider is in a side pot they pay for", async () => {
  const s = await show(); const [a, b] = [await member(), await member()]; await follow(a, b); await follow(b, a);
  const [id] = await send(a, s, [line(s, "One")]);
  const go2 = await round(s, { as: "next_go" }), pot = await round(s, { as: "sidepot", fee_cents: 1000 });
  await db.query(`select horsegpt.class_ride_enter($1, $2)`, [pot, [id]]);
  await ask(a, id, "pass", { to_user: b }); const r = await request(id);
  await signIn(b);
  await mustFail(`select horsegpt.entry_request_answer($1, true, $2)`, [r, JSON.stringify({ horse_name: "Theirs", rider_name: "Sample New Rider" })], /HG_IN_POT/);
  await asOwner(); const p = (await one(`select id from horsegpt.entries where class_id = $1`, [pot])).id;
  await scratch(a, p);
  must(await answer(b, r, { horse_name: "Theirs", rider_name: "Sample New Rider" }) === "yes", "handed over");
  await asOwner();
  same((await rows(`select entrant_id = $2 mine, rider_name r, horse_name h from horsegpt.entries where class_id = any ($1)`, [[s.cls, go2], b])).map((x) => `${x.mine} ${x.r} ${x.h}`), Array(2).fill("true Sample New Rider Theirs"), "both rounds");
  same((await one(`select entrant_id e from horsegpt.entries where id = $1`, [p])).e, a, "the pot entry they scratched stays theirs");
});
await check("a handed-over entry leaves its friends' draw, and doesn't keep a back number the old rider still wears", async () => {
  const s = await show(); const [a, b] = [await member(), await member()]; await follow(a, b); await follow(b, a);
  const [one1, two] = await send(a, s, [line(s, "One"), line(s, "Two")]);
  await signIn(s.owner); await db.query(`select horsegpt.back_numbers_give($1, 'rider')`, [s.event]); await db.query(`select horsegpt.draw_together($1)`, [[one1, two]]);
  await ask(a, one1, "pass", { to_user: b }); await answer(b, await request(one1), { horse_name: "Theirs", rider_name: "Sample New Rider" });
  await signIn(s.owner); await db.query(`select horsegpt.back_numbers_give($1, 'rider')`, [s.event]);
  await asOwner(); const got = await rows(`select id, back_number n, buddy_group g from horsegpt.entries where event_id = $1`, [s.event]);
  const [x, y] = [one1, two].map((id) => got.find((g) => g.id === id));
  must(x.n && y.n && x.n !== y.n, `two riders with one number: ${JSON.stringify(got)}`);
  must(x.g === null && y.g !== null, "still drawn with the old rider's friends");
});
await check("numbers given by horse: another horse gets its own number when the old horse still wears it, and a rider's own number stays", async () => {
  const s = await show(); const a = await member();
  const [id] = await send(a, s, [line(s, "One")]); const second = (await one(`insert into horsegpt.entries (event_id, class_id, horse_name, rider_name) values ($1, $2, 'One', 'Sample Rider Two') returning id`, [s.event, s.cls])).id;
  await signIn(s.owner); await db.query(`select horsegpt.back_numbers_give($1, 'horse')`, [s.event]);
  await ask(a, id, "horse", { horse_name: "Two" });
  const no = async (x) => { await asOwner(); return (await one(`select back_number n from horsegpt.entries where id = $1`, [x])).n; };
  must(await no(id) === null && await no(second) === "1", "the old horse keeps its number, the new one waits for its own");
  const t = await show(); const [only, other] = await send(a, t, [line(t, "One"), line(t, "Three")]);
  await signIn(t.owner); await db.query(`select horsegpt.back_numbers_give($1, 'rider')`, [t.event]);
  await ask(a, only, "horse", { horse_name: "Two" });
  must(await no(only) === "1" && await no(other) === "1", "a rider's number is theirs on any horse");
});
await check("my download holds what the Producer Office keeps about me, and nothing of anyone else's", async () => {
  const s = await office(); const [me, other] = [await member(), await member()];
  await signIn(me); const page = (await one(`insert into horsegpt.profiles (kind, name, slug) values ('rider', 'Sample Rider One', 'sample-one-' || left(gen_random_uuid()::text, 8)) returning id`)).id;
  const [id] = await send(me, s, [line(s, "One")]);
  await asOwner();
  const put = async (sql, args) => (await one(`${sql} returning id`, args)).id;
  await put(`insert into horsegpt.payout_checks (event_id, payee_key, payee_name, payee_profile_id, amount_cents, recorded_by) values ($1, $2::text, 'Sample Rider One', $2::uuid, 5000, $3)`, [s.event, page, s.owner]);
  const series = await put(`insert into horsegpt.event_series (owner_id, name) values ($1, 'Sample Summer Series')`, [me]);
  await put(`insert into horsegpt.event_series_shows (series_id, event_id) values ($1, $2)`, [series, s.event]);
  const slot = await put(`insert into horsegpt.sponsor_slots (event_id, kind, title) values ($1, 'buckle', 'Sample buckle')`, [s.event]);
  await put(`insert into horsegpt.sponsor_asks (slot_id, user_id, business_name) values ($1, $2, 'Sample Feed')`, [slot, me]);
  const sponsor = await put(`insert into horsegpt.event_sponsors (event_id, name) values ($1, 'Sample Feed')`, [s.event]);
  const offer = await put(`insert into horsegpt.sponsor_offers (event_id, sponsor_id, title) values ($1, $2, 'Free coffee')`, [s.event, sponsor]);
  await put(`insert into horsegpt.sponsor_offer_claims (offer_id, user_id, code) values ($1, $2, 'ABC123')`, [offer, me]);
  await put(`insert into horsegpt.sponsor_counts (sponsor_id, user_id, kind) values ($1, $2, 'seen')`, [sponsor, me]);
  await put(`insert into horsegpt.event_thanks (event_id, user_id, body) values ($1, $2, 'Thank you all')`, [s.event, me]);
  const result = await put(`insert into horsegpt.results (event_id, class_id, data_source_id, rider_name, rider_profile_id, status) select $1, $2, data_source_id, 'Sample Rider One', $3, 'official' from horsegpt.events where id = $1`, [s.event, s.cls, page]);
  await put(`insert into horsegpt.event_awards (event_id, result_id, kind, title, winner_name, created_by) values ($1, $2, 'Buckle', 'High point', 'Sample Rider One', $3)`, [s.event, result, s.owner]);
  await put(`insert into horsegpt.run_scores (entry_id, judge_no, score, saved_by) values ($1, 1, 71, $2)`, [id, s.owner]);
  await put(`insert into horsegpt.event_blasts (event_id, body, sent_by) values ($1, 'Draw at noon', $2)`, [s.event, s.owner]);
  const mine = async (who) => { await signIn(who); return (await one(`select horsegpt.my_data_export() x`)).x; };
  const RIDER = ["prize_money_handed_to_me", "points_series", "sponsor_spots_asked_for", "sponsor_offers_claimed", "sponsors_seen", "event_thank_you_notes", "awards_won", "judges_scores_of_my_runs"], OFFICE = ["awards_written", "office_notices_sent"];
  const x = await mine(me), o = await mine(s.owner), none = await mine(other);
  for (const k of RIDER) must(x[k]?.length === 1 && o[k]?.length === 0 && none[k]?.length === 0, `${k}: ${JSON.stringify([x[k], o[k], none[k]])}`);
  for (const k of OFFICE) must(o[k]?.length === 1 && x[k]?.length === 0 && none[k]?.length === 0, `${k}: ${JSON.stringify([x[k], o[k], none[k]])}`);
  must(x.points_series[0].shows.length === 1 && x.prize_money_handed_to_me[0].event, "the shows' names");
  must(!JSON.stringify([...RIDER.map((k) => x[k])]).includes(s.owner), "who wrote it down stays out");
  await signIn(me);
  await mustFail(`select horsegpt.producer_my_data()`, [], /permission denied/);
  await mustFail(`select horsegpt.on_deck_tell($1)`, [id], /permission denied/);
});
await check("a handed-over entry pays its new rider", async () => {
  const s = await show(); const [a, b] = [await member(), await member()]; await follow(a, b); await follow(b, a);
  await setClass(s.cls, { payout_by: "rule", division_count: 1 });
  const [id] = await send(a, s, [line(s, "One")]); await draw(s);
  await ask(a, id, "pass", { to_user: b }); const r = await request(id);
  must(await answer(b, r, { horse_name: "Theirs", rider_name: "Sample New Rider" }) === "agreed", "the office answers once it is drawn"); await answer(s.owner, r);
  await runAll([id], [15]); await finalize(s.cls);
  const due = await rows(`select payee_name from horsegpt.payouts_due($1)`, [s.event]);
  same(due.map((d) => d.payee_name), ["Sample New Rider"], "paid");
});
await finish();
