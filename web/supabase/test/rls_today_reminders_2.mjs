// Today and Reminders, part 2 of 2: when alerts ring (moved, late, snoozed, repeating, all day), quiet hours, the bell, and the morning summary.
// Usage: DATABASE_URL=postgres://... node supabase/test/rls_today_reminders_2.mjs
import { as, check, db, finish, mustFail } from "./harness/rls-harness.mjs";
import { asOwner, cnt, eq, ok, one, rows, world } from "./harness/barn_care-helpers.mjs";

const tick = async () => { await asOwner(); return (await one("select horsegpt.care_tick() j")).j; };
const alerts = (ev) => rows("select id, status, channel, occurs_at, due_at, rings, user_id from horsegpt.care_notifications where event_id = $1 order by due_at, channel", [ev]);
const bell = (uid, kind = "care_due") => rows("select title, body, link, email_state, read_at from horsegpt.notifications where user_id = $1 and kind = $2 order by created_at", [uid, kind]);
/** An item of w.O's on Dash, starting p from now, with one alert. */
async function item(w, start, minutes, extra = {}) {
  await as("authenticated", w.O.id);
  const e = { all_day: false, repeat_freq: "none", tz: "UTC", ...extra };
  const id = (await one(`insert into horsegpt.calendar_events (animal_id, area_code, title, starts_at, all_day, repeat_freq, tz) values ($1, 'health', 'Vet visit', ${start}, $2, $3, $4) returning id`,
    [w.dash, e.all_day, e.repeat_freq, e.tz])).id;
  await db.query("select horsegpt.calendar_alerts_set($1, $2, $3, $4)", [id, [minutes].flat(), e.channels ?? ["app"], e.untilDone ?? false]);
  return id;
}
const quiet = async (uid, from, to) => { await asOwner(); await db.query(`insert into horsegpt.member_alert_times (user_id, quiet_on, quiet_from, quiet_to, morning_on, morning_at, tz) values ($1, true, (now() at time zone 'UTC' + $2::interval)::time, (now() at time zone 'UTC' + $3::interval)::time, false, '06:00', 'UTC')`, [uid, from, to]); };

await check("an alert rings once, lands in the bell with a link to the date, and dismissing it clears the bell", async () => {
  const w = await world();
  const ev = await item(w, "now() + interval '1 hour'", 60);
  await tick(); await tick();
  const a = await alerts(ev);
  eq(a.map((x) => x.status), ["due"], "one alert");
  const b = await bell(w.O.id);
  eq(b.length, 1, "one line in the bell");
  ok(b[0].title === "Dash: Vet visit" && b[0].link.startsWith(`/calendar/${ev}?at=`), `bell says ${b[0].title} ${b[0].link}`);
  await as("authenticated", w.O.id);
  await db.query("select horsegpt.reminder_dismiss($1)", [a[0].id]);
  ok((await bell(w.O.id))[0].read_at, "bell cleared");
});

await check("a moved date rings again at its new time, the old one doesn't, and Done stops the new one", async () => {
  const w = await world();
  const ev = await item(w, "now() + interval '2 hours'", 60);
  await tick();
  await as("authenticated", w.O.id);
  await db.query("select horsegpt.calendar_complete($1, p_action => 'move', p_move_to => now() + interval '20 hours')", [ev]);
  await tick();
  const a = await alerts(ev);
  eq(a.map((x) => x.status), ["cancelled", "pending"], "old one off, new one waiting");
  await as("authenticated", w.O.id);
  await db.query("select horsegpt.calendar_complete($1, now() + interval '20 hours')", [ev]);
  await tick();
  eq((await alerts(ev)).map((x) => x.status), ["cancelled", "cancelled"], "nothing rings after Done");
  await as("authenticated", w.O.id);
  await db.query("select horsegpt.calendar_complete($1, p_action => 'reopen')", [ev]);
  await tick();
  eq((await alerts(ev)).map((x) => x.status), ["cancelled", "pending"], "Undo brings the alert back");
});

await check("an alert set after its time rings right away, only the nearest one, and not for something already over", async () => {
  const w = await world();
  const ev = await item(w, "now() + interval '3 hours'", [1440, 10080]);
  await tick(); await tick();
  eq((await alerts(ev)).map((x) => x.status), ["due"], "one late alert");
  const over = await item(w, "now() - interval '3 hours'", 1440);
  await tick();
  eq((await alerts(over)).length, 0, "over already");
});

await check("something with no time rings at the all-day hour, however its midnight or noon was saved", async () => {
  const w = await world();
  const ev = await item(w, "((now() at time zone 'America/Denver')::date + 1 + time '12:00') at time zone 'America/Denver'", 0, { all_day: true, tz: "America/Denver" });
  await asOwner();
  const ring = await one("select to_char(horsegpt._ring_at(starts_at, all_day, tz, 0) at time zone tz, 'HH24:MI') noon, to_char(horsegpt._ring_at(starts_at - interval '12 hours', all_day, tz, 1440) at time zone tz, 'HH24:MI') midnight from horsegpt.calendar_events where id = $1", [ev]);
  eq(await one("select to_char(horsegpt._ring_at((now() at time zone 'UTC')::date::timestamp at time zone 'UTC', true, 'UTC', 1440), 'HH24') h"), { h: "08" }, "8 in the morning");
  eq(ring, { noon: "08:00", midnight: "08:00" }, "8 in the morning in the member's zone");
});

await check("Snooze brings the alert back later and leaves the date alone; nobody else's alert, and not for ever", async () => {
  const w = await world();
  const ev = await item(w, "now() + interval '30 minutes'", 60);
  await tick();
  const [a] = await alerts(ev);
  await as("authenticated", w.S.id);
  await mustFail("select horsegpt.reminder_snooze($1, now() + interval '1 hour')", [a.id], /HG_NOT_FOUND/);
  await as("authenticated", w.O.id);
  await mustFail("select horsegpt.reminder_snooze($1, now() + interval '2 years')", [a.id], /HG_SNOOZE/);
  await db.query("select horsegpt.reminder_snooze($1, now() + interval '1 hour')", [a.id]);
  await tick();
  eq((await alerts(ev)).map((x) => x.status), ["pending"], "waiting");
  await asOwner();
  await db.query("update horsegpt.care_notifications set due_at = now() - interval '1 minute' where id = $1", [a.id]);
  await tick();
  eq((await alerts(ev)).map((x) => x.status), ["due"], "back");
  eq((await bell(w.O.id)).length, 2, "in the bell again");
  eq(await cnt("select count(*) n from horsegpt.calendar_occurrences where event_id = $1", [ev]), 0, "date not moved");
});

await check("keep reminding until it is done: rings again after the wait, stops at the limit and when dismissed", async () => {
  const w = await world();
  const ev = await item(w, "now() - interval '1 minute'", 0, { untilDone: true });
  await tick();
  const waited = async () => { await asOwner(); await db.query("update horsegpt.care_notifications set marked_due_at = now() - interval '3 hours' where event_id = $1", [ev]); await tick(); return (await alerts(ev))[0].rings; };
  eq([await waited(), await waited(), await waited()], [2, 3, 3], "three in all");
  ok((await bell(w.O.id)).some((x) => x.title.startsWith("Not marked done yet: ")), "says why");
});

/** An emailed "keep reminding me" alert that went out three hours ago, and what one more run of the timer does with it. */
const emailed = async (ev) => { await asOwner(); await db.query("update horsegpt.care_notifications set status = 'sent', sent_at = now() - interval '3 hours', marked_due_at = now() - interval '3 hours' where event_id = $1 and channel = 'email' and status = 'due'", [ev]); };
const emails = async (ev) => (await alerts(ev)).filter((x) => x.channel === "email").map((x) => [x.status, x.rings]);

await check("an emailed alert goes out again only while its date is open: not after Done, Skip, a move or taking the date off", async () => {
  const w = await world();
  const ends = {
    open: null,
    done: (ev) => db.query("select horsegpt.calendar_complete($1)", [ev]),
    skip: (ev) => db.query("select horsegpt.calendar_complete($1, p_action => 'skip')", [ev]),
    move: (ev) => db.query("select horsegpt.calendar_complete($1, p_action => 'move', p_move_to => now() + interval '9 days')", [ev]),
    removed: (ev) => db.query("update horsegpt.calendar_events set status = 'cancelled' where id = $1", [ev]),
    redated: (ev) => db.query("update horsegpt.calendar_events set starts_at = now() + interval '9 days' where id = $1", [ev]),
  };
  for (const [how, end] of Object.entries(ends)) {
    const ev = await item(w, "now() - interval '1 minute'", 0, { untilDone: true, channels: ["email"] });
    await tick();
    await emailed(ev);
    await as("authenticated", w.O.id);
    if (end) await end(ev);
    await tick();
    eq(await emails(ev), end ? [["sent", 1]] : [["due", 2]], how);
  }
});

await check("clearing missed days stops their emailed alerts, and Undo of Done starts them again", async () => {
  const w = await world();
  const ev = await item(w, "now() - interval '1 minute'", 0, { untilDone: true, channels: ["email"], repeat_freq: "daily" });
  await tick();
  await emailed(ev);
  await as("authenticated", w.O.id);
  await db.query("select horsegpt.calendar_catch_up($1, now())", [ev]);
  await tick();
  eq((await emails(ev))[0], ["sent", 1], "cleared");
  await as("authenticated", w.O.id);
  await db.query("select horsegpt.calendar_complete($1, p_action => 'reopen')", [ev]);
  await tick();
  eq((await emails(ev))[0], ["due", 2], "open again");
});

await check("a helper who has left the barn gets no more alerts: not the next email, not one that was waiting, and no morning summary", async () => {
  const w = await world();
  await as("authenticated", w.O.id);
  const give = async (start) => {
    const ev = (await one(`insert into horsegpt.calendar_events (barn_id, animal_id, area_code, title, starts_at, assignees) values ($1, $2, 'barn', 'Check legs', ${start}, array[$3::uuid]) returning id`, [w.barn, w.dash, w.S.id])).id;
    await db.query("select horsegpt.calendar_alerts_set($1, '{0}', '{email}', true, $2)", [ev, [w.S.id]]);
    return ev;
  };
  // While still on the team, no morning summary: at the usual hour the first tick would rightly send one, and this check would depend on the clock.
  await asOwner();
  await db.query("insert into horsegpt.member_alert_times (user_id, quiet_on, quiet_from, quiet_to, morning_on, morning_at, tz) values ($1, false, '21:00', '06:00', false, '06:00', 'UTC')", [w.S.id]);
  await as("authenticated", w.O.id);
  const [rung, waiting] = [await give("now() - interval '1 minute'"), await give("now() + interval '5 hours'")];
  await tick();
  await emailed(rung);
  await db.query("update horsegpt.barn_members set removed_at = now() where barn_id = $1 and user_id = $2", [w.barn, w.S.id]);
  await db.query("update horsegpt.member_alert_times set morning_on = true, morning_at = (now() at time zone 'UTC' - interval '1 minute')::time where user_id = $1", [w.S.id]);
  await tick();
  const of = async (ev, who) => (await alerts(ev)).filter((x) => x.user_id === who.id).map((x) => x.status);
  eq([await of(rung, w.S), await of(waiting, w.S)], [["sent"], ["cancelled"]], "the helper");
  eq([await of(rung, w.O), await of(waiting, w.O)], [["due"], ["pending"]], "the owner's go on");
  eq((await bell(w.S.id, "morning_summary")).length, 0, "morning summary");
  await tick();
  eq(await of(waiting, w.S), ["cancelled"], "it doesn't come back");
});

await check("an alert names the horse only to someone who may see it", async () => {
  const w = await world();
  await as("authenticated", w.O.id);
  const ev = (await one("insert into horsegpt.calendar_events (barn_id, animal_id, area_code, title, starts_at, assignees) values ($1, $2, 'barn', 'Check legs', now() + interval '1 hour', array[$3::uuid]) returning id", [w.barn, w.dash, w.S.id])).id;
  await db.query("select horsegpt.calendar_alerts_set($1, '{60}', '{app}', false, $2)", [ev, [w.S.id]]);
  await asOwner();
  await db.query("update horsegpt.barn_members set all_horses = false, horse_ids = '{}' where barn_id = $1 and user_id = $2", [w.barn, w.S.id]);
  await tick();
  eq([(await bell(w.O.id))[0].title, (await bell(w.S.id))[0].title], ["Dash: Check legs", "Check legs"], "bell");
});

await check("quiet hours hold an alert, but not one for something that happens before they end, and never a safety alert", async () => {
  const w = await world();
  await quiet(w.O.id, "-1 hour", "+3 hours");
  const later = await item(w, "now() + interval '8 hours'", 480);
  const soon = await item(w, "now() + interval '1 hour'", 60);
  await tick();
  await db.query("update horsegpt_lockbox.email_start set asked_at = now() - interval '1 day', started_at = now() - interval '1 day'");
  eq((await alerts(later)).map((x) => x.status), ["pending"], "held");
  eq((await alerts(soon)).map((x) => x.status), ["due"], "too soon to hold");
  await db.query("insert into horsegpt.notifications (user_id, category, kind, title, show_in_app, email_state, created_at) values ($1, 'messages', 'sample', 'Hi', true, 'pending', now() - interval '1 hour'), ($1, 'safety', 'sample', 'Not back', true, 'pending', now() - interval '1 hour')", [w.O.id]);
  eq((await rows("select title from horsegpt.svc_notice_emails(100) where email = $1", [w.O.email])).map((x) => x.title), ["Not back"], "emails");
  await db.query("update horsegpt.member_alert_times set quiet_from = (now() at time zone 'UTC' + interval '2 hours')::time where user_id = $1", [w.O.id]);
  await tick();
  eq((await alerts(later)).map((x) => x.status), ["due"], "rings after");
});

await check("one alert by app and email doesn't email twice; a helper given the job gets the same alerts, a stranger never", async () => {
  const w = await world();
  await asOwner();
  await db.query("insert into horsegpt.notification_prefs (user_id, category, in_app, email) values ($1, 'reminders', true, true)", [w.O.id]);
  await as("authenticated", w.O.id);
  const ev = (await one("insert into horsegpt.calendar_events (barn_id, area_code, title, starts_at, assignees) values ($1, 'barn', 'Clean tanks', now() + interval '1 hour', array[$2::uuid]) returning id", [w.barn, w.S.id])).id;
  await db.query("select horsegpt.calendar_alerts_set($1, '{60}', '{app,email}', false, $2)", [ev, [w.S.id, w.X.id]]);
  await tick();
  eq((await alerts(ev)).map((x) => `${x.user_id === w.O.id ? "me" : x.user_id === w.S.id ? "helper" : "stranger"} ${x.channel}`).sort(), ["helper app", "helper email", "me app", "me email"], "who gets it");
  eq((await bell(w.O.id)).map((x) => x.email_state), ["none"], "no second email");
  await as("authenticated", w.O.id);
  await mustFail("select horsegpt.calendar_alerts_set($1, '{1,2,3,4,5,6}', '{app}')", [ev], /HG_TOO_MANY/);
  await mustFail("select horsegpt.calendar_alerts_set($1, '{1}', '{text}')", [ev], /HG_CHANNEL/);
  await as("authenticated", w.X.id);
  await mustFail("select horsegpt.calendar_alerts_set($1, '{1}', '{app}')", [ev], /HG_NOT_FOUND/);
});

await check("the morning summary comes once, counts today and overdue, and stays silent on an empty day or when turned off", async () => {
  const w = await world();
  await asOwner();
  const mine = (uid, on) => db.query("insert into horsegpt.member_alert_times (user_id, quiet_on, quiet_from, quiet_to, morning_on, morning_at, tz) values ($1, false, '21:00', '06:00', $2, (now() at time zone 'UTC' - interval '1 minute')::time, 'UTC')", [uid, on]);
  await mine(w.O.id, true); await mine(w.C.id, true); await mine(w.S.id, false);
  await as("authenticated", w.O.id);
  await db.query("insert into horsegpt.calendar_events (animal_id, area_code, title, starts_at, all_day, tz) values ($1, 'health', 'Vet visit', (now() at time zone 'UTC')::date::timestamp at time zone 'UTC', true, 'UTC'), ($1, 'farrier', 'Trim', now() - interval '3 days', false, 'UTC')", [w.dash]);
  await tick(); await tick();
  eq((await bell(w.O.id, "morning_summary")).map((x) => [x.title, x.body, x.link, x.email_state]), [["1 thing today, 1 overdue", "First: Vet visit", "/today", "none"]], "owner");
  eq((await bell(w.C.id, "morning_summary")).length + (await bell(w.S.id, "morning_summary")).length, 0, "nobody else");
});

await check("the morning summary counts a date moved forward to today, or to a day already gone, and not one moved away", async () => {
  const w = await world();
  await asOwner();
  for (const uid of [w.O.id, w.C.id]) {
    await db.query("insert into horsegpt.member_alert_times (user_id, quiet_on, quiet_from, quiet_to, morning_on, morning_at, tz) values ($1, false, '21:00', '06:00', true, (now() at time zone 'UTC' - interval '1 minute')::time, 'UTC')", [uid]);
  }
  await as("authenticated", w.O.id);
  const day = (n) => `((now() at time zone 'UTC')::date + ${n})::timestamp at time zone 'UTC'`;
  const move = async (title, from, to, freq = "none") => {
    const id = (await one(`insert into horsegpt.calendar_events (animal_id, area_code, title, starts_at, all_day, repeat_freq, tz) values ($1, 'health', $2, ${day(from)}, true, $3, 'UTC') returning id`, [w.dash, title, freq])).id;
    await db.query(`select horsegpt.calendar_complete($1, ${day(from)}, p_action => 'move', p_move_to => ${day(to)})`, [id]);
  };
  await move("Vet visit", 7, 0);
  await tick();
  eq((await bell(w.O.id, "morning_summary")).map((x) => [x.title, x.body]), [["1 thing today", "First: Vet visit"]], "moved to today");
  await move("Trim", 7, -2, "weekly");
  await move("Dentist", 0, 5);
  await move("Bath", 9, 3);
  const n = async (from, to) => { await asOwner(); return (await one(`select n from horsegpt._day_count($1, ${day(from)}, ${day(to)}, true)`, [w.O.id])).n; };
  eq([await n(0, 1), await n(-14, 0), await n(3, 4), await n(5, 6)], [1, 1, 1, 1], "today, overdue, and the days the others moved to");
  eq((await bell(w.C.id, "morning_summary")).length, 0, "nobody else");
});

await check("the next date a care record books gets the usual alert, unless the member picked one or it comes back with its own", async () => {
  const w = await world();
  await as("authenticated", w.O.id);
  const add = async (picked) => (await one("select horsegpt.care_record_add(p_animal => $1, p_area => 'farrier', p_kind => 'farrier', p_occurred_on => current_date, p_next_due_on => current_date + 40, p_remind_minutes => $2, p_tz => 'UTC') j", [w.dash, picked])).j.event_id;
  const [plain, picked, same, two] = [await add([]), await add([1440]), await add([0]), await add([1440, 60])];
  await asOwner();
  const back = (await one("insert into horsegpt.calendar_events (created_by, animal_id, area_code, kind, title, starts_at, source_table, source_id, created_at) values ($1, $2, 'farrier', 'due', 'Came back', now(), 'care_records', gen_random_uuid(), now() - interval '1 day') returning id", [w.O.id, w.dash])).id;
  const set = (ev) => rows("select minutes_before m, channel c from horsegpt.event_reminders where event_id = $1 order by 1", [ev]);
  eq([await set(plain), await set(picked), await set(same), await set(two), await set(back)],
    [[{ m: 0, c: "app" }], [{ m: 1440, c: "app" }], [{ m: 0, c: "app" }], [{ m: 60, c: "app" }, { m: 1440, c: "app" }], []], "alerts");
});

await check("members read and set only their own quiet hours", async () => {
  const w = await world();
  await quiet(w.O.id, "-1 hour", "+1 hour");
  await as("authenticated", w.S.id);
  eq(await cnt("select count(*) n from horsegpt.member_alert_times"), 0, "sees another member's");
  eq((await one("select quiet_on, morning_on from horsegpt.my_alert_times()")), { quiet_on: false, morning_on: true }, "Admin's choice until they choose");
  await mustFail("insert into horsegpt.member_alert_times (user_id, quiet_on, quiet_from, quiet_to, morning_on, morning_at, tz) values ($1, true, '20:00', '05:00', true, '05:00', 'UTC')", [w.X.id], /row-level security/);
  await as("anon", null);
  await mustFail("select * from horsegpt.my_alert_times()", [], /permission denied/);
});

await finish();
