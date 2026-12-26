// Producer office, everyone around the show: templates, copies, series, awards, sponsors, offers, thank-you notes, notices with the parent's copy, and the office's day (20261226010400 to 010600).
// Usage: DATABASE_URL=postgres://... node supabase/test/rls_producer_people.mjs
import { asOwner, check, db, finish, mustFail } from "./harness/rls-harness.mjs";
import { admin, member } from "./harness/screen_gaps-helpers.mjs";
import { flag, must, one, rows, setting, show, signIn } from "./harness/events-helpers.mjs";
import { linkParent } from "./harness/profiles_social-helpers.mjs";
import { crowd, enterAll, fact, finalize, office, runAll, setClass, staff } from "./harness/producer-helpers.mjs";

/** A member who comes of age in this many years. */
const child = async (years) => { const id = await member(); await fact(`update horsegpt.accounts set adult_on = current_date + $2::int * 365, is_18_plus = false where user_id = $1`, [id, years]); return id; };
const enteredBy = (s, uid, name = "Sample Me", horse = "Sample Star") => enterAll(s, s.cls, [[name, horse, { entrant_id: uid }]]);
const slot = async (s, more = {}) => (await one(`select horsegpt.sponsor_slot_save(null, $1, $2) id`, [s.event, { kind: "Class", title: "Open 4D sponsor", price_cents: 25000, class_id: s.cls, gives_for: "added_money", ...more }])).id;
const ask = (id, name = "Sample Feed Store") => one(`select horsegpt.sponsor_ask($1, $2, 'https://example.com', 'Glad to help') id`, [id, name]);
const added = async (s) => Number((await one(`select added_money_cents c from horsegpt.classes where id = $1`, [s.cls])).c);
const told = async (uid, kind) => { await asOwner(); return rows(`select title, body from horsegpt.notifications where user_id = $1 and kind = $2`, [uid, kind]); };

await check("a template adds its classes with no fees made up, and only an admin changes templates", async () => {
  const s = await office();
  const t = await one(`select id, jsonb_array_length(classes) n from horsegpt.event_templates where name = '4D barrel race'`);
  must((await one(`select horsegpt.event_use_template($1, $2) n`, [s.event, t.id])).n === t.n, "all of them");
  const c = await one(`select entry_fee_cents, payout_by, division_count from horsegpt.classes where event_id = $1 and name = 'Senior'`, [s.event]);
  must(Number(c.entry_fee_cents) === 0 && c.payout_by === "hand" && c.division_count === 2, JSON.stringify(c));
  await mustFail(`select horsegpt.event_template_save(null, '{"name":"Mine"}', 'because')`, [], /HG_NOT_ALLOWED/);
  await asOwner(); const boss = await admin(); await signIn(boss);
  await mustFail(`select horsegpt.event_template_save(null, '{"name":"Mine"}', '')`, [], /HG_REASON/);
  await db.query(`select horsegpt.event_template_save($1, '{"active":false}', 'not used')`, [t.id]);
  await signIn(s.owner); await mustFail(`select horsegpt.event_use_template($1, $2)`, [s.event, t.id], /HG_NOT_FOUND/);
});
await check("a copied event is a draft on the new dates with its classes and rules, and no riders, results or money", async () => {
  const s = await office({ division_count: 4, added_money_cents: 10000 });
  await enterAll(s, s.cls, crowd(3));
  const id = (await one(`select horsegpt.event_copy($1, current_date + 50, 'Sample Creek Fall') id`, [s.event])).id;
  const e = await one(`select name, status, starts_on - current_date days, owner_id from horsegpt.events where id = $1`, [id]);
  must(e.status === "draft" && e.days === 50 && e.owner_id === s.owner && e.name === "Sample Creek Fall", JSON.stringify(e));
  const c = await one(`select division_count, entry_fee_cents::int fee, added_money_cents::int added, status from horsegpt.classes where event_id = $1`, [id]);
  must(c.division_count === 4 && c.fee === 5000 && c.added === 10000 && c.status === "open", JSON.stringify(c));
  must(!(await rows(`select 1 from horsegpt.entries where event_id = $1`, [id])).length, "no riders come along");
  await signIn(await member()); await mustFail(`select horsegpt.event_copy($1, current_date + 50)`, [s.event], /HG_NOT_ALLOWED/);
});
await check("series points: ties share, a show can count double, only the best shows count, and too few shows ranks last", async () => {
  const s = await office();
  const series = (await one(`select horsegpt.series_save(null, '{"name":"Sample Series","points":[10,8,6],"best_shows":1,"min_shows":2,"counts_for":"rider"}') id`)).id;
  const event2 = (await one(`select horsegpt.event_copy($1, current_date + 40) id`, [s.event])).id;
  const s2 = { ...s, event: event2, cls: (await one(`select id from horsegpt.classes where event_id = $1`, [event2])).id };
  await setClass(s.cls, { show_on_horsegpt: true }); await setClass(s2.cls, { show_on_horsegpt: true });
  const a = await enterAll(s, s.cls, [["Sample Ann", "A1"], ["Sample Bo", "B1"], ["Sample Cy", "C1"]]); await runAll(a, [15, 15.2, 15.2]); await finalize(s.cls);
  const b = await enterAll(s2, s2.cls, [["Sample Ann", "A1"], ["Sample Bo", "B1"]]); await runAll(b, [16, 15]); await finalize(s2.cls);
  await db.query(`select horsegpt.series_show_set($1, $2, 1), horsegpt.series_show_set($1, $3, 2)`, [series, s.event, event2]);
  const list = async () => (await rows(`select rank, who, points::float p, shows, eligible from horsegpt.series_standings($1)`, [series])).map((r) => [r.rank, r.who, r.p, r.shows, r.eligible].join(" ")).join("; ");
  must(await list() === "1 Sample Bo 20 2 true; 2 Sample Ann 16 2 true; 3 Sample Cy 7 1 false", await list());
  await db.query(`select horsegpt.series_save($1, '{"best_shows":null}')`, [series]);
  must((await list()).startsWith("1 Sample Bo 27 2 true; 2 Sample Ann 26 2 true"), await list());
  await signIn((await show()).owner); await mustFail(`select horsegpt.series_save($1, '{"name":"Mine now"}')`, [series], /HG_NOT_ALLOWED/);
  await mustFail(`select horsegpt.series_drop($1)`, [series], /HG_NOT_ALLOWED/);
  await signIn(s.owner); await db.query(`select horsegpt.series_save($1, '{"is_public":false}')`, [series]);
  await signIn(await member()); await mustFail(`select * from horsegpt.series_standings($1)`, [series], /HG_NOT_FOUND/);
  must(!(await rows(`select 1 from horsegpt.event_series where id = $1`, [series])).length, "a private series isn't in the table either");
});
await check("an award takes the winner's name from the result, never from another show's", async () => {
  const s = await office(); const ids = await enterAll(s, s.cls, crowd(1)); await runAll(ids, [15]);
  const run = (await one(`select id from horsegpt.results where class_id = $1`, [s.cls])).id;
  const id = (await one(`select horsegpt.award_save(null, $1) id`, [{ event_id: s.event, result_id: run, kind: "buckle", title: "Fast time buckle" }])).id;
  must((await one(`select winner_name w from horsegpt.event_awards where id = $1`, [id])).w === "Sample Rider 1", "from the result");
  const other = await show(); await signIn(other.owner);
  await mustFail(`select horsegpt.award_save(null, $1)`, [{ event_id: other.event, result_id: run, kind: "buckle", title: "Not theirs" }], /HG_NOT_FOUND/);
  await mustFail(`select horsegpt.award_save($1, '{"title":"Changed"}')`, [id], /HG_NOT_ALLOWED/); await mustFail(`select horsegpt.award_drop($1)`, [id], /HG_NOT_ALLOWED/);
});
await check("a sponsor asks, the office says yes, and the money reaches the class once", async () => {
  const s = await office(); const biz = await member(); const late = await member(); await signIn(s.owner);
  const spot = await slot(s); const was = await added(s);
  await signIn(late); const second = (await ask(spot, "Sample Tack Shop")).id;
  await signIn(biz); const first = (await ask(spot)).id;
  must(!(await rows(`select 1 from horsegpt.sponsor_asks where user_id = $1`, [late])).length, "one business can't see the other");
  await mustFail(`select horsegpt.sponsor_ask_answer($1, true)`, [first], /HG_NOT_ALLOWED/);
  await signIn(s.owner); await db.query(`select horsegpt.sponsor_ask_answer($1, true, true)`, [first]);
  must(await added(s) === was + 25000, "added once");
  await mustFail(`select horsegpt.sponsor_ask_answer($1, true, true)`, [first], /HG_ANSWERED/);
  await mustFail(`select horsegpt.sponsor_ask_answer($1, true, true)`, [second], /HG_TAKEN/);
  must(await added(s) === was + 25000, "still once");
  must((await one(`select name from horsegpt.event_sponsors where event_id = $1`, [s.event])).name === "Sample Feed Store", "on the event");
  must((await told(biz, "sponsor_answer")).length === 1 && (await told(s.owner, "sponsor_ask")).length === 2, "both sides hear");
});
await check("a teen can't take on a sponsorship, and a child under 13 sees no sponsors at all", async () => {
  const s = await office(); const spot = await slot(s);
  await db.query(`insert into horsegpt.event_sponsors (event_id, name) values ($1, 'Sample Feed Store')`, [s.event]);
  const sponsor = (await one(`select id from horsegpt.event_sponsors where event_id = $1`, [s.event])).id;
  const offer = (await one(`select horsegpt.sponsor_offer_save(null, $1, $2) id`, [s.event, { sponsor_id: sponsor, title: "Free coffee", for_whom: "everyone" }])).id;
  const teen = await child(3); const kid = await child(8);
  await signIn(teen); await mustFail(`select horsegpt.sponsor_ask($1, 'Sample Co', null, null)`, [spot], /HG_ADULTS/);
  await signIn(kid);
  for (const sql of [`select 1 from horsegpt.sponsor_slots`, `select 1 from horsegpt.sponsor_offers`, `select 1 from horsegpt.sponsor_board()`, `select 1 from horsegpt.sponsor_offers_list('${s.event}')`]) must(!(await rows(sql)).length, sql);
  await mustFail(`select horsegpt.sponsor_offer_claim($1)`, [offer], /HG_NOT_FOUND/);
  await db.query(`select horsegpt.sponsor_seen($1, 'seen')`, [[sponsor]]);
  must(!(await rows(`select 1 from horsegpt.sponsor_counts`)).length, "and is never counted");
});
await check("an offer: one code each, only for people entered, no more than there are, used once", async () => {
  const s = await office(); const [a, b, c] = [await member(), await member(), await member()];
  await enteredBy(s, a); await enteredBy(s, b, "Sample Bo", "Sample Dust"); await signIn(s.owner);
  const sponsor = (await one(`insert into horsegpt.event_sponsors (event_id, name) values ($1, 'Sample Feed Store') returning id`, [s.event])).id;
  const offer = (await one(`select horsegpt.sponsor_offer_save(null, $1, $2) id`, [s.event, { sponsor_id: sponsor, title: "Free coffee", max_claims: 1 }])).id;
  const claim = (hide = false) => one(`select horsegpt.sponsor_offer_claim($1, $2) code`, [offer, hide]);
  await signIn(c); await mustFail(`select horsegpt.sponsor_offer_claim($1)`, [offer], /HG_NOT_ENTERED/);
  await signIn(a); const code = (await claim()).code; must(code === (await claim()).code, "asking again gives the same code");
  await signIn(b); await mustFail(`select horsegpt.sponsor_offer_claim($1)`, [offer], /HG_GONE/);
  must(!(await rows(`select 1 from horsegpt.sponsor_offer_claims`)).length, "nobody sees who else claimed");
  await mustFail(`select horsegpt.sponsor_offer_use($1, $2)`, [s.event, code], /HG_NOT_ALLOWED/);
  await signIn(await staff(s, "gate")); await db.query(`select horsegpt.sponsor_offer_use($1, $2)`, [s.event, code.toLowerCase()]);
  await mustFail(`select horsegpt.sponsor_offer_use($1, $2)`, [s.event, code], /HG_BAD_CODE/);
  await signIn(a); await claim(true); must((await claim()).code === code, "a used code can't be hidden and claimed again");
  await signIn(s.owner); const r = await one(`select claims, used from horsegpt.sponsor_report($1)`, [s.event]); must(r.claims === 1 && r.used === 1, JSON.stringify(r));
});
await check("sponsor counts are people, not taps, and the office's own looks don't count", async () => {
  const s = await office(); const fan = await member(); await signIn(s.owner);
  const id = (await one(`insert into horsegpt.event_sponsors (event_id, name) values ($1, 'Sample Feed Store') returning id`, [s.event])).id;
  const look = (kind) => db.query(`select horsegpt.sponsor_seen($1, $2)`, [[id], kind]);
  await look("seen"); await signIn(fan); await look("seen"); await look("seen"); await look("opened");
  must(!(await rows(`select 1 from horsegpt.sponsor_report($1)`, [s.event])).length, "the report is the office's");
  await signIn(s.owner); const r = await one(`select people_saw s, people_opened o from horsegpt.sponsor_report($1)`, [s.event]); must(r.s === 1 && r.o === 1, JSON.stringify(r));
});
await check("thank-you notes come from people who were there, in the days after, and only the office reads them", async () => {
  const s = await office(); const rider = await member(); await enteredBy(s, rider);
  const save = `select horsegpt.event_thanks_save($1, 'Great ground, thank you')`;
  await signIn(rider); await mustFail(save, [s.event], /HG_THANKS/);
  await asOwner(); await db.query(`update horsegpt.events set starts_on = current_date - 1, ends_on = current_date - 1 where id = $1`, [s.event]);
  await signIn(rider); await db.query(save, [s.event]); await db.query(save, [s.event]);
  await signIn(await member()); await mustFail(save, [s.event], /HG_THANKS/); must(!(await rows(`select 1 from horsegpt.event_thanks`)).length, "not for everyone");
  await signIn(s.owner); must((await rows(`select 1 from horsegpt.event_thanks_list($1)`, [s.event])).length === 1, "one each");
});
await check("a notice reaches the riders, a child's goes to the linked parent too, and the day has a limit", async () => {
  const s = await office(); const [grown, parent, teen] = [await member(), await member(), await child(3)];
  await linkParent(parent, teen); await enteredBy(s, grown); await enteredBy(s, teen, "Sample Teen", "Sample Dot");
  await setting("producer_blasts_per_day", 1); await signIn(s.owner);
  const send = [`select horsegpt.event_blast($1, null, 'entered', 'Running an hour late') n`, [s.event]];
  must((await one(...send)).n === 2, "both riders");
  const log = await one(`select sent_to, parent_copies from horsegpt.event_blasts where event_id = $1`, [s.event]); must(log.sent_to === 2 && log.parent_copies === 1, JSON.stringify(log));
  await mustFail(...send, /HG_RATE_LIMIT/);
  must((await told(parent, "event_notice_parent"))[0]?.body === "Running an hour late" && (await told(teen, "event_notice")).length === 1, "the same words");
  await flag("producer_blasts", false); await signIn(s.owner); await mustFail(...send, /HG_OFF/);
  await signIn(grown); await mustFail(...send, /HG_NOT_ALLOWED/); must(!(await rows(`select 1 from horsegpt.event_blasts`)).length, "the log is the office's");
});
await check("the office's day shows what waits, and only for shows a person helps run", async () => {
  const s = await office(); await enterAll(s, s.cls, crowd(2)); await slot(s); const helper = await staff(s, "secretary");
  for (const who of [s.owner, helper]) { await signIn(who); const d = await one(`select * from horsegpt.producer_today()`); must(d.entries === 2 && d.classes_to_draw === 1 && d.spots_open === 1, JSON.stringify(d)); }
  await signIn(await member()); must(!(await rows(`select 1 from horsegpt.producer_today()`)).length, "nothing for anyone else");
});
await finish();
