// Class limits, waiting lists, several entries at once, team partners, paying and notices (migrations 20261225180300 and 180400).
// Usage: DATABASE_URL=postgres://... node supabase/test/rls_events_entering.mjs
import { as, asOwner, check, db, finish, mustFail } from "./harness/rls-harness.mjs";
import { member } from "./harness/screen_gaps-helpers.mjs";
import { enter, flag, follow, must, one, rows, setting, show, signIn, takeIn } from "./harness/events-helpers.mjs";

const line = (s, horse, more = {}) => ({ class_id: s.cls, horse_name: horse, rider_name: "Sample Rider", ...more });
await check("a full class refuses the next entry, and the waiting list gets the spot that opens, in order", async () => {
  const s = await show({ cls: { entry_limit: 1 } }); const [a, b, c] = [await member(), await member(), await member()];
  await signIn(b);
  await mustFail(`select horsegpt.waitlist_join($1, null, 'Sample B', null)`, [s.cls], /HG_NOT_FULL/);
  await signIn(a);
  const id = (await one(...enter(s.event, [line(s, "Sample A")]))).ids[0];
  await signIn(b);
  await mustFail(...enter(s.event, [line(s, "Sample B")]), /HG_CLASS_FULL/);
  must((await one(`select horsegpt.waitlist_join($1, null, 'Sample B', null) n`, [s.cls])).n === 1, "first in line");
  await signIn(c);
  await db.query(`select horsegpt.waitlist_join($1, null, 'Sample C', null)`, [s.cls]);
  must((await rows(`select 1 from horsegpt.event_waitlist`)).length === 1, "members see only their own place");
  await signIn(a);
  await db.query(`update horsegpt.entries set status = 'scratched' where id = $1`, [id]);
  await mustFail(...enter(s.event, [line(s, "Sample A2")]), /HG_CLASS_FULL/);
  await signIn(b);
  must((await one(`select my_offer_until u from horsegpt.event_spots($1)`, [s.event])).u, "offered to the first in line");
  await db.query(...enter(s.event, [line(s, "Sample B")]));
  await asOwner();
  must((await one(`select status from horsegpt.event_waitlist where user_id = $1`, [b])).status === "taken", "taken");
});
await check("an offer nobody takes goes to the next in line when the job runs", async () => {
  const s = await show({ cls: { entry_limit: 1 } }); const [a, b, c] = [await member(), await member(), await member()];
  await signIn(a);
  const id = (await one(...enter(s.event, [line(s, "Sample A")]))).ids[0];
  for (const m of [b, c]) { await signIn(m); await db.query(`select horsegpt.waitlist_join($1, null, 'Sample', null)`, [s.cls]); }
  await asOwner();
  await db.query(`update horsegpt.event_waitlist set created_at = now() + interval '1 second' where user_id = $1`, [c]);
  await signIn(a);
  await db.query(`update horsegpt.entries set status = 'scratched' where id = $1`, [id]);
  await asOwner();
  await db.query(`update horsegpt.event_waitlist set offered_until = now() - interval '1 minute' where user_id = $1`, [b]);
  await as("service_role");
  await db.query(`select horsegpt.event_notices_run()`);
  await asOwner();
  const st = await rows(`select user_id, status from horsegpt.event_waitlist order by created_at`);
  must(st[0].status === "missed" && st[1].status === "offered", JSON.stringify(st));
});
await check("several entries go in together or not at all, and the same horse can't go in twice", async () => {
  const s = await show(); const a = await member();
  await signIn(a);
  must((await one(...enter(s.event, [line(s, "One"), line(s, "Two")]))).ids.length === 2, "both in");
  await mustFail(...enter(s.event, [line(s, "Three"), line(s, "one")]), /HG_ALREADY_IN/);
  must((await one(`select count(*)::int n from horsegpt.entries`)).n === 2, "Three isn't in either");
  await setting("event_enter_many_max", 1);
  await signIn(a);
  await mustFail(...enter(s.event, [line(s, "Four"), line(s, "Five")]), /HG_TOO_MANY: 1/);
});
await check("an event with entry rules takes no entry without a yes, and the yes is timed by us", async () => {
  const s = await show({ ev: { entry_terms: "Helmets for under 18s." } }); const a = await member();
  await signIn(a);
  await mustFail(...enter(s.event, [line(s, "One")]), /HG_AGREE/);
  await db.query(...enter(s.event, [line(s, "One")], true));
  must((await one(`select terms_agreed_at t from horsegpt.entries`)).t, "kept");
});
await check("a partner counts only after they say yes, and only someone I know can be asked", async () => {
  const s = await show({ cls: { team_event: true } }); const [a, b, stranger] = [await member(), await member(), await member()];
  await follow(a, b);
  await signIn(a);
  const id = (await one(...enter(s.event, [line(s, "Head", { team_role: "header" })]))).ids[0];
  await mustFail(`select horsegpt.partner_ask($1, $2)`, [id, stranger], /HG_NOT_FOUND/);
  await db.query(`select horsegpt.partner_ask($1, $2)`, [id, b]);
  await signIn(b);
  const ask = (await rows(`select * from horsegpt.partner_asks($1)`, [s.event]))[0];
  must(ask.to_me && ask.team_role === "heeler", JSON.stringify(ask));
  await signIn(stranger);
  await mustFail(`select horsegpt.partner_answer($1, true, null, 'Heel')`, [ask.id], /HG_NOT_FOUND/);
  await signIn(b);
  const mine = (await one(`select horsegpt.partner_answer($1, true, null, 'Heel', 'Sample B') id`, [ask.id])).id;
  await signIn(a);
  must((await one(`select partner_entry_id p from horsegpt.entries where id = $1`, [id])).p === mine, "linked both ways");
});
await check("a test card payment is saved once, a real card is refused, and paid in full marks the entries paid", async () => {
  const s = await show(); const a = await member();
  await signIn(a);
  await db.query(...enter(s.event, [line(s, "One")]));
  await mustFail(`select horsegpt.record_event_payment('cs_test_a1', $1, $2, 5000, 'usd', null)`, [s.event, a], /permission denied/);
  await as("service_role");
  const pay = (id, cents) => one(`select horsegpt.record_event_payment($1, $2, $3, $4, 'usd', 'pi_' || $1) r`, [id, s.event, a, cents]);
  await mustFail(`select horsegpt.record_event_payment('cs_live_a1', $1, $2, 5000, 'usd', null)`, [s.event, a], /check constraint/);
  must((await pay("cs_test_a1", 2000)).r && !(await pay("cs_test_a1", 2000)).r, "once");
  const status = async () => { await asOwner(); return (await one(`select status from horsegpt.entries where entrant_id = $1`, [a])).status; };
  must((await status()) === "pending", "part paid is not paid");
  await as("service_role"); await pay("cs_test_a2", 3000);
  must((await status()) === "paid", "all paid");
  await signIn(await member());
  must((await rows(`select 1 from horsegpt.event_payments`)).length === 0, "payments are private");
  await signIn(s.owner);
  must((await rows(`select 1 from horsegpt.event_payments`)).length === 2, "the office sees them");
});
await check("an entry the office marked paid is never asked for again, and a card refund opens the entries back up", async () => {
  const s = await show(); const [cash, card] = [await member(), await member()];
  for (const m of [cash, card]) { await signIn(m); await db.query(...enter(s.event, [line(s, "One")])); }
  const left = async (m) => { await signIn(m); const o = await one(`select * from horsegpt.my_event_owed($1)`, [s.event]); return Number(o.total_cents) - Number(o.paid_cents); };
  await mustFail(`update horsegpt.entries set paid_how = 'office' where entrant_id = $1`, [card], /permission denied/);
  await signIn(s.owner);
  await db.query(`update horsegpt.entries set status = 'paid' where entrant_id = $1`, [cash]);
  await db.query(`update horsegpt.entries set status = 'checked_in' where entrant_id = $1`, [cash]);
  must((await left(cash)) === 0 && (await left(card)) === 5000, "cash stays paid after check-in");
  await as("service_role");
  await db.query(`select horsegpt.record_event_payment('cs_test_r1', $1, $2, 5000, 'usd', 'pi_r1')`, [s.event, card]);
  must((await left(card)) === 0, "card counted once");
  await as("service_role");
  await db.query(`select horsegpt.refund_event_payment('pi_r1')`);
  must((await left(card)) === 5000, "owed again");
  await asOwner();
  must((await one(`select status from horsegpt.entries where entrant_id = $1`, [card])).status === "entered", "open again");
});
await check("notices start off; once on, each goes out once: last call to those not entered, and new matches to a saved search", async () => {
  const s = await show(); const [a, b] = [await member(), await member()];
  await signIn(s.owner);
  await db.query(`update horsegpt.events set entries_close_at = now() + interval '5 hours' where id = $1`, [s.event]);
  await signIn(b);
  await db.query(...enter(s.event, [line(s, "In already")]));
  for (const m of [a, b]) { await signIn(m); await db.query(`insert into horsegpt.event_saves (event_id) values ($1)`, [s.event]); }
  await signIn(a);
  await db.query(`select horsegpt.event_search_save('Breakaway in Oklahoma', '{"states":["OK"],"disciplines":["Breakaway roping"]}', false)`);
  await asOwner();
  await db.query(`update horsegpt.saved_alerts set last_checked_at = now() - interval '1 hour'`);
  await takeIn([{ ref: "1", name: "Sample Sooner Breakaway", starts_on: "2099-01-01", state: "OK", disciplines: ["Breakaway roping"] }, { ref: "2", name: "Sample Texas", starts_on: "2099-01-01", state: "TX", disciplines: ["Breakaway roping"] }]);
  await as("service_role");
  must((await one(`select horsegpt.event_notices_run() n`)).n === 0, "off");
  await flag("event_alerts", true);
  await as("service_role");
  must((await one(`select horsegpt.event_notices_run() n`)).n === 2, "two notices");
  must((await one(`select horsegpt.event_notices_run() n`)).n === 0, "never twice");
  await asOwner();
  const got = (await rows(`select user_id, title from horsegpt.notifications where kind in ('event_last_call', 'event_match') order by title`)).map((r) => r.title);
  must(got[0].startsWith('1 new event for "Breakaway in Oklahoma"') && got[1].startsWith("Last call for entries: Sample Creek"), JSON.stringify(got));
});
await check("a saved search takes only the finder's own filters, each of the right type", async () => {
  await signIn(await member());
  const save = (f) => [`select horsegpt.event_search_save('Sample search', $1, false) id`, [f]];
  const bad = ['{"added":"x"}', '{"added":"500"}', '{"added":1.5}', '{"added":-1}', '{"added":1e400}', '{"states":"abc"}', '{"states":null}', '{"states":[1]}', '{"kinds":{}}', '{"disciplines":[["a"]]}',
    '{"from":"abc"}', '{"from":"2027-02-30"}', '{"to":20270101}', '{"to":"infinity"}', '{"lat":91}', '{"lng":"x"}', '{"miles":0}', '{"open":"yes"}', '{"q":7}', '{"other":1}', '[]', 'null', null];
  for (const f of bad) await mustFail(...save(f), /HG_BAD_VALUE/);
  must((await rows(`select 1 from horsegpt.saved_alerts`)).length === 0, "nothing odd was saved");
  const all = { q: "sooner", states: ["OK"], kinds: ["show"], disciplines: ["Breakaway roping"], from: "2027-01-01", to: "2027-12-31", lat: 35.5, lng: -97.5, miles: 100, added: 500, open: true, who: "saved", sort: "near" };
  must((await one(...save(JSON.stringify(all)))).id, "every filter the finder has is kept");
});
await check("one saved search that can't be read is paused, and everyone else still gets notices and waiting-list offers", async () => {
  const s = await show({ cls: { entry_limit: 1 } }); const [a, b, c, good] = [await member(), await member(), await member(), await member()];
  const odd = ['{"added":"x"}', '{"states":"abc"}', '{"from":"abc"}', '{"states":null}', '{"lat":1e400,"lng":1,"miles":5}'];
  await signIn(good);
  await db.query(`select horsegpt.event_search_save('Sample good', '{"states":["OK"]}', false)`);
  // Put in past the check, the way an older row could be.
  await asOwner();
  for (const f of odd) await db.query(`insert into horsegpt.saved_alerts (owner_id, query, target_kind, filters) values ($1, 'Sample odd', 'event', $2)`, [await member(), f]);
  await db.query(`update horsegpt.saved_alerts set last_checked_at = now() - case when query = 'Sample odd' then interval '2 hours' else interval '1 hour' end`);
  await takeIn([{ ref: "1", name: "Sample Sooner Show", starts_on: "2099-01-01", state: "OK", lat: 35.5, lng: -97.5 }]);
  await asOwner();
  await db.query(`update horsegpt.events set lat = 35.5, lng = -97.5 where state = 'OK'`);
  await signIn(a);
  const id = (await one(...enter(s.event, [line(s, "Sample A")]))).ids[0];
  for (const m of [b, c]) { await signIn(m); await db.query(`select horsegpt.waitlist_join($1, null, 'Sample', null)`, [s.cls]); }
  await asOwner();
  await db.query(`update horsegpt.event_waitlist set created_at = now() + interval '1 second' where user_id = $1`, [c]);
  await signIn(a);
  await db.query(`update horsegpt.entries set status = 'scratched' where id = $1`, [id]);
  await asOwner();
  await db.query(`update horsegpt.event_waitlist set offered_until = now() - interval '1 minute' where user_id = $1`, [b]);
  await flag("event_alerts", true);
  await as("service_role");
  await db.query(`select horsegpt.event_notices_run()`);
  await asOwner();
  must((await rows(`select 1 from horsegpt.notifications where user_id = $1 and kind = 'event_match'`, [good])).length === 1, "the good search got its notice");
  must((await one(`select status from horsegpt.event_waitlist where user_id = $1`, [c])).status === "offered", "the offer moved on");
  const kept = await rows(`select query, paused from horsegpt.saved_alerts`);
  must(kept.length === odd.length + 1 && kept.every((k) => k.paused === (k.query === "Sample odd")), JSON.stringify(kept));
});
await check("two copies of a horse put together: outside entries go with it and come back, and a copy waiting in line stops it", async () => {
  const s = await show({ cls: { entry_limit: 1 } }); const [a, me] = [await member(), await member()];
  await signIn(a);
  await db.query(...enter(s.event, [line(s, "Sample A")]));
  await signIn(me);
  const horse = async () => (await one(`insert into horsegpt.animals (name) values ('Sample Twin') returning id`)).id;
  const [kept, copy] = [await horse(), await horse()];
  await db.query(`select horsegpt.outside_entry_save(null, jsonb_build_object('event_name', 'Sample Away Show', 'starts_on', current_date + 9, 'animal_id', $1::uuid))`, [copy]);
  const at = async () => (await one(`select animal_id from horsegpt.outside_entries`)).animal_id;
  await db.query(`select horsegpt.waitlist_join($1, $2, null, null)`, [s.cls, copy]);
  await mustFail(`select horsegpt.horse_merge($1, $2)`, [kept, copy], /HG_BUSY: event_waitlist/);
  await asOwner(); await db.query(`update horsegpt.event_waitlist set status = 'left' where user_id = $1`, [me]); await signIn(me);
  const { r } = await one(`select horsegpt.horse_merge($1, $2) r`, [kept, copy]);
  must(r.moved === 1 && (await at()) === kept, "the outside entry moved to the horse that is kept");
  await db.query(`select horsegpt.horse_unmerge($1)`, [r.id]);
  must((await at()) === copy, "and went back when it was taken apart");
});
await finish();
