// Questions, corrections, arena reviews, invites, who is going and entries made elsewhere (migration 20261226202200).
// Usage: DATABASE_URL=postgres://... node supabase/test/rls_events_people.mjs
import { asOwner, check, db, finish, mustFail } from "./harness/rls-harness.mjs";
import { admin, member } from "./harness/screen_gaps-helpers.mjs";
import { flag, follow, must, one, rows, setting, show, signIn, takeIn } from "./harness/events-helpers.mjs";

const outside = async () => {
  await takeIn([{ ref: "77", name: "Sample Flats Rodeo", kind: "rodeo", starts_on: "2099-05-05", venue: "Sample Flats", city: "Flats", state: "OK", contact: "Call the office" }]);
  await asOwner();
  return one(`select id, slug, venue_id from horsegpt.events where source_ref = '77'`);
};
await check("a question reaches the office, only the office answers, and everyone can read both", async () => {
  const s = await show(); const [a, b] = [await member(), await member()];
  await signIn(a);
  const q = (await one(`select horsegpt.event_question_ask($1, 'Is there a warm-up pen?') id`, [s.event])).id;
  await signIn(b);
  await mustFail(`select horsegpt.event_question_answer($1, 'Yes')`, [q], /HG_OFFICE_ONLY/);
  await signIn(s.owner);
  await db.query(`select horsegpt.event_question_answer($1, 'Yes, behind the barn.')`, [q]);
  await signIn(b);
  const r = (await rows(`select * from horsegpt.event_questions_list($1)`, [s.event]))[0];
  must(r.answer === "Yes, behind the barn." && r.from_office && !r.can_drop, JSON.stringify(r));
  await mustFail(`select horsegpt.event_question_drop($1)`, [q], /HG_NOT_YOURS/);
  await mustFail(`insert into horsegpt.event_questions (event_id, body) values ($1, 'straight in')`, [s.event], /permission denied/);
  await asOwner();
  must((await rows(`select kind from horsegpt.notifications where user_id in ($1, $2) and kind in ('event_question', 'event_answer')`, [s.owner, a])).length === 2, "both were told");
});
await check("where nobody runs the event here, a member who knows can answer; the daily limit holds", async () => {
  const e = await outside(); const [a, b] = [await member(), await member()];
  await setting("event_questions_per_day", 1);
  await signIn(a);
  const q = (await one(`select horsegpt.event_question_ask($1, 'Are dogs allowed?') id`, [e.id])).id;
  await mustFail(`select horsegpt.event_question_ask($1, 'And parking?')`, [e.id], /HG_RATE_LIMIT: 1 a day/);
  await signIn(b);
  await db.query(`select horsegpt.event_question_answer($1, 'On a leash')`, [q]);
  must(!(await one(`select from_office f from horsegpt.event_questions_list($1)`, [e.id])).f, "not shown as the office's answer");
});
await check("a blocked member's question is out of sight", async () => {
  const s = await show(); const [a, b] = [await member(), await member()];
  await signIn(a);
  await db.query(`select horsegpt.event_question_ask($1, 'Hello there office')`, [s.event]);
  await signIn(b);
  await db.query(`insert into horsegpt.blocks (blocker, blocked) values ($1, $2)`, [b, a]);
  must((await rows(`select 1 from horsegpt.event_questions_list($1)`, [s.event])).length === 0 && (await rows(`select 1 from horsegpt.event_questions`)).length === 0, "hidden in the list and in the table");
});
await check("a correction to an unclaimed event goes in once enough members agree, and the source can't undo it", async () => {
  const e = await outside(); const [a, b, c] = [await member(), await member(), await member()];
  await signIn(a);
  must((await one(`select horsegpt.event_edit_send($1, 'venue', 'Sample Flats Fairgrounds') r`, [e.id])).r === "sent", "sent");
  const ed = (await one(`select id from horsegpt.event_edits_open($1)`, [e.id])).id;
  await mustFail(`select horsegpt.event_edit_agree($1)`, [ed], /HG_OWN/);
  await signIn(b);
  must((await one(`select horsegpt.event_edit_send($1, 'venue', 'sample flats fairgrounds') r`, [e.id])).r === "agreed", "the same one counts as agreeing");
  await mustFail(`select horsegpt.event_edit_put($1, null)`, [ed], /permission denied/);
  await signIn(c);
  must((await one(`select horsegpt.event_edit_agree($1) r`, [ed])).r, "third member tips it");
  await outside();
  must((await one(`select venue from horsegpt.events where id = $1`, [e.id])).venue === "Sample Flats Fairgrounds", "the correction stays");
});
await check("on an event with an office only the office decides; bad values are refused", async () => {
  const s = await show(); const [a, b, c] = [await member(), await member(), await member()];
  await signIn(a);
  await mustFail(`select horsegpt.event_edit_send($1, 'starts_on', 'soon')`, [s.event], /HG_BAD_VALUE/);
  await mustFail(`select horsegpt.event_edit_send($1, 'name', 'asdf')`, [s.event], /HG_BAD_VALUE/);
  await mustFail(`select horsegpt.event_edit_send($1, 'status', 'final')`, [s.event], /check constraint/);
  await db.query(`select horsegpt.event_edit_send($1, 'city', 'Othertown')`, [s.event]);
  const ed = (await one(`select id from horsegpt.event_edits_open($1)`, [s.event])).id;
  for (const m of [b, c]) { await signIn(m); must(!(await one(`select horsegpt.event_edit_agree($1) r`, [ed])).r, "votes don't decide here"); }
  await mustFail(`select horsegpt.event_edit_decide($1, true)`, [ed], /HG_NOT_FOUND/);
  await signIn(s.owner);
  await db.query(`select horsegpt.event_edit_decide($1, true)`, [ed]);
  must((await one(`select city from horsegpt.events where id = $1`, [s.event])).city === "Othertown", "taken");
});
await check("a problem report is only for the sender and those who run it", async () => {
  const s = await show(); const [a, b] = [await member(), await member()];
  await signIn(a);
  await db.query(`select horsegpt.event_edit_send($1, 'report', 'made_up', 'no such place')`, [s.event]);
  await signIn(b);
  must((await rows(`select 1 from horsegpt.event_edits`)).length === 0 && (await rows(`select 1 from horsegpt.event_edits_open($1)`, [s.event])).length === 0, "others don't see it");
  await signIn(await admin());
  must((await rows(`select note from horsegpt.event_edits_open()`))[0].note === "no such place", "staff do");
});
await check("the note on an open correction, who sent it and who decided it are only for the sender and the office", async () => {
  const s = await show(); const [a, b] = [await member(), await member()];
  await signIn(a);
  await db.query(`select horsegpt.event_edit_send($1, 'city', 'Othertown', 'Sample private note')`, [s.event]);
  const table = async () => rows(`select note, sent_by from horsegpt.event_edits where event_id = $1`, [s.event]);
  must((await table())[0].note === "Sample private note", "the sender reads their own");
  await signIn(b);
  must((await table()).length === 0, "another member reads nothing from the table");
  const seen = await rows(`select * from horsegpt.event_edits_open($1)`, [s.event]);
  must(seen.length === 1 && seen[0].value === "Othertown" && seen[0].note === null && !("sent_by" in seen[0]), "they still see the correction, without the note or the sender");
  await signIn(s.owner);
  must((await table())[0].note === "Sample private note", "the office reads it");
  await db.query(`select horsegpt.event_edit_decide((select id from horsegpt.event_edits_open($1)), true)`, [s.event]);
  await signIn(b);
  must((await table()).length === 0, "nor once it is decided");
});
await check("only somebody who entered at an arena can review it", async () => {
  const e = await outside(); const a = await member();
  await asOwner(); await db.query(`select set_config('horsegpt.event_intake', 'on', true)`);
  await db.query(`update horsegpt.events set starts_on = current_date - 5 where id = $1`, [e.id]);
  await signIn(a);
  await mustFail(`select horsegpt.event_venue_review_save($1, 5, 4, 'Good ground')`, [e.venue_id], /HG_NOT_ENTERED/);
  await db.query(`select horsegpt.outside_entry_save(null, $1)`, [JSON.stringify({ event_id: e.id, class_name: "Open", horse_name: "Sample Horse" })]);
  await db.query(`select horsegpt.event_venue_review_save($1, 5, 4, 'Good ground')`, [e.venue_id]);
  await signIn(await member());
  const r = await rows(`select * from horsegpt.event_venue_reviews_list($1)`, [e.venue_id]);
  must(r.length === 1 && r[0].stars === 5 && !r[0].mine, JSON.stringify(r));
  await mustFail(`select horsegpt.event_venue_review_drop($1)`, [r[0].id], /HG_NOT_YOURS/);
});
await check("who is going shows only people I follow, not under 18s, not blocked, not those who keep their name off", async () => {
  const s = await show(); const [me, a, kid, shy, stranger] = [await member(), await member(), await member(), await member(), await member()];
  await asOwner();
  // a trigger locks the age field; off for this line only, inside a transaction that is rolled back
  await db.query(`alter table horsegpt.accounts disable trigger accounts_guard_age`);
  await db.query(`update horsegpt.accounts set adult_on = current_date + 900 where user_id = $1`, [kid]);
  await db.query(`alter table horsegpt.accounts enable trigger accounts_guard_age`);
  for (const x of [a, kid, shy]) await follow(me, x);
  for (const x of [a, kid, shy, stranger]) { await signIn(x); await db.query(`insert into horsegpt.event_rsvps (event_id, show_name) values ($1, $2)`, [s.event, x !== shy]); }
  const who = async () => { await signIn(me); return (await rows(`select user_id from horsegpt.event_friends(array[$1::uuid])`, [s.event])).map((r) => r.user_id); };
  must((await who()).join() === a, "only the one");
  must((await one(`select horsegpt.event_going_count($1) n`, [s.event])).n === 4, "the count has no names");
  await flag("event_minors_going", true);
  must((await who()).length === 2, "staff can open it for under 18s");
  await signIn(a);
  await db.query(`insert into horsegpt.blocks (blocker, blocked) values ($1, $2)`, [a, me]);
  must((await who()).join() === kid, "a block hides them");
});
await check("invites go only to people who follow or are followed, once, and the day's limit holds", async () => {
  const s = await show(); const [me, a, b, stranger] = [await member(), await member(), await member(), await member()];
  await follow(me, a); await follow(b, me);
  await signIn(me);
  must((await one(`select horsegpt.event_invite($1, $2) n`, [s.event, [a, stranger]])).n === 1, "the stranger isn't asked");
  must((await one(`select horsegpt.event_invite($1, $2) n`, [s.event, [a]])).n === 0, "not twice");
  await setting("event_invites_per_day", 1);
  await signIn(me);
  await mustFail(`select horsegpt.event_invite($1, $2)`, [s.event, [b]], /HG_RATE_LIMIT: 1 a day/);
  await signIn(stranger);
  must((await rows(`select 1 from horsegpt.event_invites`)).length === 0, "others can't read invites");
});
await check("entries made elsewhere are the member's own, and only with their own horse", async () => {
  const [a, b] = [await member(), await member()];
  await signIn(a);
  const id = (await one(`select horsegpt.outside_entry_save(null, $1) id`, [JSON.stringify({ event_name: "Sample Night Jackpot", starts_on: "2099-01-01", fee_cents: 4000 })])).id;
  await db.query(`select horsegpt.outside_entry_save($1, $2)`, [id, JSON.stringify({ event_name: "Sample Night Jackpot", starts_on: "2099-01-01", fee_cents: 4500, status: "paid" })]);
  must((await one(`select fee_cents from horsegpt.outside_entries`)).fee_cents === 4500, "changed");
  await signIn(b);
  must((await rows(`select 1 from horsegpt.outside_entries`)).length === 0, "private");
  await db.query(`select horsegpt.outside_entry_drop($1)`, [id]);
  await mustFail(`select horsegpt.outside_entry_save($1, '{"event_name":"Mine now","starts_on":"2099-01-01"}')`, [id], /HG_NOT_FOUND/);
  await asOwner();
  const horse = (await one(`insert into horsegpt.animals (owner_id, name) values ($1, 'Sample Mare') returning id`, [a])).id;
  await signIn(b);
  await mustFail(`select horsegpt.outside_entry_save(null, $1)`, [JSON.stringify({ event_name: "Sample", starts_on: "2099-01-01", animal_id: horse })], /HG_NOT_YOURS/);
  await mustFail(`select * from horsegpt.guardian_teen_events($1)`, [a], /HG_NOT_PARENT/);
  await asOwner();
  must((await rows(`select 1 from horsegpt.outside_entries where id = $1`, [id])).length === 1, "still there");
});
await finish();
