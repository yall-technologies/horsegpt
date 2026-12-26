// Booking rules, days off, waiting list, packs, moving, missed visits, reviews, favorites and recommendations (20261225190400, 190500). Made-up people.
// Usage: DATABASE_URL=postgres://... node supabase/test/rls_directory_booking.mjs
import { asOwner, check, db, finish, mustFail } from "./harness/rls-harness.mjs";
import { admin } from "./harness/profiles_social-helpers.mjs";
import { business, enter, once, person, run, same, val } from "./harness/biz-helpers.mjs";

const week = [0, 1, 2, 3, 4, 5, 6].map((dow) => ({ dow, start: "09:00", end: "12:00" }));
async function offer(rules = {}) {
  const b = await business();
  await asOwner();
  const id = await val("insert into horsegpt.booking_offers (owner_id, kind, title, minutes, open_times, tz, capacity, active) values ($1, 'lesson', 'Sample lesson', 60, $2, 'America/Denver', 1, true) returning id", [b.owner, JSON.stringify(week)]);
  await run(b.owner, "booking_rules_set", id, { page: b.id, ...rules });
  return { ...b, offer: id };
}
const day = (n) => new Date(Date.now() + n * 86400000).toISOString().slice(0, 10);
const slots = async (uid, id, from = day(3), days = 1) => { await enter(uid); return (await db.query("select starts_at from horsegpt.booking_open_slots($1, $2, $3)", [id, from, days])).rows.map((r) => r.starts_at); };
const book = (uid, id, at, more = {}) => once(uid, "biz_book", id, at, more);
const told = async (uid, kind) => { await asOwner(); return Number(await val("select count(*) from horsegpt.notifications where user_id = $1 and kind = $2", [uid, kind])); };

await check("a gap, notice, how far ahead and days off all take times away", async () => {
  const o = await offer();
  const me = await person();
  same((await slots(me, o.offer)).length, 3, "three hours, three times");
  await run(o.owner, "booking_rules_set", o.offer, { page: o.id, gap_minutes: 30 });
  same((await slots(me, o.offer)).length, 2, "with a gap");
  await run(o.owner, "booking_rules_set", o.offer, { page: o.id, notice_hours: 24 * 7 });
  same((await slots(me, o.offer)).length, 0, "too soon");
  await run(o.owner, "booking_rules_set", o.offer, { page: o.id, ahead_days: 2 });
  same((await slots(me, o.offer)).length, 0, "too far out");
  await run(o.owner, "booking_rules_set", o.offer, { page: o.id });
  await run(o.owner, "biz_day_off_set", day(3), day(3), null);
  same((await slots(me, o.offer)).length, 0, "day off");
  await enter(me); await mustFail("select horsegpt.booking_rules_set($1, '{}')", [o.offer], /HG_NOT_YOURS/);
});

await check("yes at once confirms and adds a client, an address is asked for when needed, and a taken time stays taken", async () => {
  const o = await offer({ yes_at_once: true, needs_address: true });
  const [me, other] = [await person(), await person()];
  const [at] = await slots(me, o.offer);
  await mustFail("select horsegpt.biz_book($1, $2, '{}')", [o.offer, at], /HG_NEEDS_ADDRESS/);
  const b = await book(me, o.offer, at, { address: "1 Sample Rd" });
  await asOwner(); same(await val("select status from horsegpt.offer_bookings where id = $1", [b]), "confirmed", "at once");
  same((await run(o.owner, "biz_clients_of", o.id, null)).length, 1, "client");
  await enter(other); await mustFail("select horsegpt.biz_book($1, $2, '{\"address\":\"2 Sample Rd\"}')", [o.offer, at], /HG_TAKEN/);
});

await check("cancelling tells whoever is waiting, and a pack gets its visit back unless it was late", async () => {
  const o = await offer({ yes_at_once: true, cancel_hours: 24 });
  const [me, next] = [await person(), await person()];
  const [at] = await slots(me, o.offer);
  await book(me, o.offer, at);
  const client = (await run(o.owner, "biz_clients_of", o.id, null))[0].id;
  await run(o.owner, "biz_pass_give", o.offer, client, 5, "Paid cash", null);
  const [, second] = [0, (await slots(me, o.offer))[0]];
  const b = await book(me, o.offer, second);
  const left = async () => (await once(me, "booking_rules", o.offer)).pass_left;
  same(await left(), 4, "one used");
  await run(next, "biz_wait", o.offer, day(3), true);
  await run(me, "booking_set_status", b, "cancelled", null);
  same([await left(), await told(next, "booking_opened")], [5, 1], "early");
  const c = await book(me, o.offer, second);
  await asOwner(); await db.query("update horsegpt.booking_offers set cancel_hours = 168 where id = $1", [o.offer]);
  await run(me, "booking_set_status", c, "cancelled", null);
  await asOwner(); same(await val("select late_cancel from horsegpt.offer_bookings where id = $1", [c]), true, "late");
  same(await left(), 4, "late keeps it used");
});

await check("a member's move waits for a yes again, a stranger can't move it, and a missed visit is said only after its time", async () => {
  const o = await offer({ cancel_hours: 0 });
  const [me, other] = [await person(), await person()];
  const times = await slots(me, o.offer);
  const b = await book(me, o.offer, times[0]);
  await run(o.owner, "booking_set_status", b, "confirmed", null);
  await enter(other); await mustFail("select horsegpt.booking_move($1, $2)", [b, times[1]], /HG_NOT_FOUND/);
  same(await once(me, "booking_move", b, times[1]), "requested", "asks again");
  same(await once(o.owner, "booking_move", b, times[2]), "requested", "the pro keeps its state");
  await run(o.owner, "booking_set_status", b, "confirmed", null);
  await mustFail("select horsegpt.booking_outcome($1, 'client_no_show')", [b], /HG_TOO_SOON/);
  await asOwner(); await db.query("update horsegpt.offer_bookings set starts_at = now() - interval '2 hours', ends_at = now() - interval '1 hour' where id = $1", [b]);
  await enter(me); await mustFail("select horsegpt.booking_outcome($1, 'done')", [b], /HG_NOT_FOUND/);
  await run(o.owner, "booking_outcome", b, "done");
  await run(me, "biz_review_save", o.id, { stars: 5, points: { on_time: 4, made_up: 5 } });
  same((await run(other, "biz_reviews_of", o.id, 0)).map((r) => [r.used, r.points, r.mine]), [[true, { on_time: 4 }, false]], "marked as really booked");
});

await check("a business can't review itself, answers once in its own words, and staff hide a flagged review with a reason", async () => {
  const [b, me, other, staff] = [await business(), await person(), await person(), (await asOwner(), await admin())];
  await enter(b.owner); await mustFail("select horsegpt.biz_review_save($1, '{\"stars\":5}')", [b.id], /HG_OWN_REVIEW/);
  const r = await once(me, "biz_review_save", b.id, { stars: 1, body: "Never came" });
  same(await once(me, "biz_review_save", b.id, { stars: 2, body: "Came late" }), r, "one review each");
  await enter(other); await mustFail("select horsegpt.biz_review_reply($1, 'x')", [r], /HG_NOT_YOURS/);
  await run(b.owner, "biz_review_reply", r, "Sorry about that");
  await run(other, "biz_review_flag", r, "rude", null);
  await enter(other); await mustFail("select horsegpt.admin_biz_waiting()", [], /HG_NOT_YOURS/);
  const flag = (await once(staff, "admin_biz_waiting")).flags[0].id;
  await mustFail("select horsegpt.admin_biz_decide('flag', $1, true, '')", [flag], /HG_WHY/);
  await run(staff, "admin_biz_decide", "flag", flag, true, "Names a private person");
  same([(await run(other, "biz_reviews_of", b.id, 0)).length, (await run(me, "biz_reviews_of", b.id, 0))[0].hidden], [0, true], "hidden from others, its writer still sees it");
  same((await once(other, "biz_page", b.id)).rating.reviews, 0, "and out of the average");
});

await check("one favorite a year for each kind, shown only after enough votes, and recommendations count once each", async () => {
  const [b, c] = [await business(), await business()];
  const people = [await person(), await person(), await person()];
  for (const p of people) await run(p, "biz_fave_vote", b.id);
  const year = new Date().getFullYear();
  const list = async () => { await enter(people[0]); return (await db.query("select id, votes from horsegpt.biz_faves_list($1, 'UT') where id = any ($2)", [year, [b.id, c.id]])).rows; };
  same(await list(), [{ id: b.id, votes: 3 }], "three votes");
  await run(people[0], "biz_fave_vote", c.id);
  same(await list(), [], "moving a vote takes it away from the first");
  const want = await once(people[0], "biz_want_save", { what: "Farrier for a sore horse", state: "UT" });
  for (const p of [people[1], people[1], people[2]]) await run(p, "biz_want_answer", want, b.id, "Ask for a Friday");
  const w = (await run(people[1], "biz_wants_list", want, null))[0];
  same([w.answers[0].votes, w.answers.length, w.mine], [2, 1, false], "two people said it");
});

await check("numbers are only for the business, and My data holds what I wrote", async () => {
  const [b, me] = [await business(), await person()];
  await run(me, "biz_seen", b.id, "view"); await run(b.owner, "biz_seen", b.id, "view");
  await enter(me); await mustFail("select horsegpt.biz_numbers($1)", [b.id], /HG_NOT_YOURS/);
  same((await once(b.owner, "biz_numbers", b.id, 30)).now, { view: 1 }, "its own visits don't count");
  await run(me, "biz_review_save", b.id, { stars: 4 });
  same((await once(me, "my_directory_data")).reviews.length, 1, "my data");
  await enter(me); await mustFail("select horsegpt.run_directory_reminders()", [], /permission denied/);
});

await finish();
