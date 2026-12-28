// The Apps list, pins, the apps members make, their entries, reviews and reports: who can see and change what.
// Usage: DATABASE_URL=postgres://... node supabase/test/rls_app_store.mjs
import { as, asOwner, check, db, finish, mustFail } from "./harness/rls-harness.mjs";
import { admin, expect, member, one, rows, WHY } from "./harness/staff-helpers.mjs";

const me = (uid) => as("authenticated", uid);
const HEAD = { name: "Feed list", tagline: "Who eats what", description: "What each horse gets", category: "Barn & Care", icon: "farm", tone: "gold", can_copy: true };
const BLOCKS = [
  { type: "field", key: "bales", label: "Bales", kind: "number", required: true }, { type: "field", key: "horse", label: "Horse", kind: "horse" },
  { type: "total", label: "All bales", how: "sum", field: "bales" }, { type: "history" },
];
const flag = async (key, on) => { await asOwner(); await db.query(`update horsegpt.feature_flags set enabled = $2 where key = $1`, [key, on]); };
const setting = async (key, n) => { await asOwner(); await db.query(`update horsegpt.system_settings set value = to_jsonb($2::int) where key = $1`, [key, n]); };
const save = async (uid, id = null, head = {}, blocks = BLOCKS) => {
  await me(uid);
  return (await one(`select horsegpt.mini_app_save($1, $2, $3, 'A change') id`, [id, JSON.stringify({ ...HEAD, ...head }), JSON.stringify(blocks)])).id;
};
const send = async (uid, id, on = true) => { await me(uid); return (await one(`select horsegpt.mini_app_send($1, $2) s`, [id, on])).s; };
const open = async (uid, id, draft = false) => { await me(uid); return (await one(`select horsegpt.mini_app_open($1, $2) a`, [id, draft])).a; };
const entry = async (uid, id, data, old = null) => { await me(uid); return (await one(`select horsegpt.mini_app_entry_save($1, $2, $3) id`, [id, old, JSON.stringify(data)])).id; };
const decide = async (staff, id, pass, pct = 100) => {
  await me(staff);
  const v = (await rows(`select * from horsegpt.admin_mini_apps('waiting')`)).find((x) => x.id === id);
  return (await one(`select horsegpt.admin_mini_app_decide($1, $2, $3, $4, $5) s`, [v.version_id, v.mark, pass, pct, WHY])).s;
};
const live = async (maker, staff) => { const id = await save(maker); await send(maker, id); await decide(staff, id, true); return id; };
const FN = "horsegpt.mini_app_save(null, '{}', '[]')";

await check("signed-out people reach none of it, and members none of the staff side", async () => {
  await as("anon", null);
  for (const sql of ["select * from horsegpt.app_list()", `select ${FN}`, "select * from horsegpt.mini_app_list()", "select * from horsegpt.app_ratings()"]) await mustFail(sql, [], /permission denied/);
  const m = await member();
  await me(m);
  for (const sql of ["select * from horsegpt.admin_app_list()", "select * from horsegpt.admin_mini_apps()", "select * from horsegpt.admin_app_reports()"]) await mustFail(sql, [], /HG_ADMIN_ONLY/);
  await mustFail(`select horsegpt.admin_app_save('money', '{"name":"Cash"}', $1)`, [WHY], /HG_ADMIN_ONLY/);
  await mustFail(`update horsegpt.app_catalog set name = 'Mine' where app_key = 'money'`, [], /permission denied/);
});

await check("pins are each member's own, keep their order and stop at the limit", async () => {
  const a = await member(), b = await member();
  await me(a);
  await db.query(`select horsegpt.app_pins_save('{money,learn,money}')`);
  const mine = (await rows(`select app_key, pin_order from horsegpt.app_list() where pin_order is not null order by pin_order`)).map((r) => r.app_key);
  expect(mine.join() === "money,learn", mine.join());
  await me(b);
  expect((await rows(`select 1 from horsegpt.member_app_choices where user_id = $1`, [a])).length === 0, "somebody else's picks show");
  expect((await rows(`select 1 from horsegpt.app_list() where pin_order is not null`)).length > 2, "starting pins are gone for others");
  await setting("app_pins_max", 1); await me(a);
  await mustFail(`select horsegpt.app_pins_save('{money,learn}')`, [], /HG_TOO_MANY: pins/);
  await setting("app_pins_max", 8); await me(a);
  await mustFail(`select horsegpt.app_pins_save('{no-such-app}')`, [], /HG_BAD_VALUE/);
});

await check("a draft is the maker's alone, and a shared app waits for staff", async () => {
  const maker = await member(), other = await member(), staff = await admin(), id = await save(maker);
  expect((await open(maker, id))?.mine === true && (await open(other, id)) === null, "a draft shows to others");
  await me(other); await mustFail(`select horsegpt.mini_app_save($1, $2, $3)`, [id, JSON.stringify(HEAD), JSON.stringify(BLOCKS)], /HG_NOT_FOUND/);
  expect((await send(maker, id)) === "in_review" && (await open(other, id)) === null, "open before it was checked");
  await me(maker); await mustFail(`select horsegpt.mini_app_save($1, $2, $3)`, [id, JSON.stringify(HEAD), JSON.stringify(BLOCKS)], /HG_WAITING/);
  expect((await decide(staff, id, false)) === "sent_back" && (await open(maker, id)).open_version.note === WHY, "the maker can't read why");
  await send(maker, id); await decide(staff, id, true);
  const seen = await open(other, id);
  expect(seen?.name === HEAD.name && seen.mine === false && seen.review_note === null && seen.open_version === null, JSON.stringify(seen));
  await me(maker); await mustFail(`select horsegpt.mini_app_send($1, true)`, [id], /nothing new to share/);
});

const waitingRow = async (staff, id) => { await me(staff); return (await rows(`select * from horsegpt.admin_mini_apps('waiting')`)).find((x) => x.id === id); };
const pass = (v, mark) => [`select horsegpt.admin_mini_app_decide($1, $2, true, 100, $3)`, [v.version_id, mark, WHY]];
await check("staff can only decide on the words they read, not on ones the maker changed since", async () => {
  const maker = await member(), other = await member(), staff = await admin(), id = await save(maker); await send(maker, id);
  const read = await waitingRow(staff, id);
  await send(maker, id, false); await save(maker, id, { description: "Something nobody on staff has read" }); await send(maker, id);
  const now = await waitingRow(staff, id);
  expect(now.version_id === read.version_id && now.mark !== read.mark, "the mark didn't follow the words");
  for (const mark of [read.mark, null, ""]) { await me(staff); await mustFail(...pass(read, mark), /HG_CHANGED/); }
  await mustFail(`select horsegpt.admin_mini_app_decide($1, $2, false, null, $3)`, [read.version_id, read.mark, WHY], /HG_CHANGED/);
  expect((await open(other, id)) === null, "unread words are out");
  await send(maker, id, false); await save(maker, id, {}, [...BLOCKS, { type: "words", text: "A part nobody read" }]); await send(maker, id);
  await me(staff); await mustFail(...pass(now, now.mark), /HG_CHANGED/);
  const last = await waitingRow(staff, id); await db.query(...pass(last, last.mark));
  expect((await open(other, id))?.blocks.length === BLOCKS.length + 1, "the read version didn't go out");
});

await check("staff don't pass an app they made while somebody else on staff could", async () => {
  const mine = await admin(), other = await admin(), id = await save(mine); await send(mine, id);
  const v = await waitingRow(mine, id);
  expect(v.needs_other === true, "not told to ask somebody else");
  await mustFail(...pass(v, v.mark), /HG_NEEDS_OTHER/);
  const theirs = await waitingRow(other, id);
  expect(theirs.needs_other === false && (await decide(other, id, true)) === "live", "the other person can't pass it");
  await me(other); await db.query(`select horsegpt.admin_mini_app_set($1, 'pause', null, $2)`, [id, WHY]);
  await me(mine); await mustFail(`select horsegpt.admin_mini_app_set($1, 'resume', null, $2)`, [id, WHY], /HG_NEEDS_OTHER/);
  await asOwner(); await db.query(`delete from horsegpt.admins where user_id <> $1`, [mine]);
  await save(mine, id, { tagline: "Only me on staff" }); await send(mine, id);
  expect((await decide(mine, id, true)) === "live", "the only person on staff is stuck");
});

await check("a change to a shared app stays the maker's until it passes, goes out to a share, and can go back", async () => {
  const maker = await member(), other = await member(), staff = await admin(), id = await live(maker, staff);
  await save(maker, id, { name: "Feed list two" });
  expect((await open(other, id)).name === HEAD.name && (await open(maker, id, true)).name === "Feed list two", "the change shows early");
  await send(maker, id); await decide(staff, id, true, 1);
  await me(staff); await db.query(`select horsegpt.admin_mini_app_set($1, 'rollout', 0, $2)`, [id, WHY]);
  expect((await open(other, id)).name === HEAD.name, "past the share");
  await me(staff); await db.query(`select horsegpt.admin_mini_app_set($1, 'rollout', 100, $2)`, [id, WHY]);
  expect((await open(other, id)).name === "Feed list two", "not out to everyone");
  await me(maker); await db.query(`select horsegpt.mini_app_manage($1, 'go_back')`, [id]);
  expect((await open(other, id)).name === HEAD.name, "didn't go back");
});

const staffDo = async (staff, id, what, pct = null) => { await me(staff); await db.query(`select horsegpt.admin_mini_app_set($1, $2, $3, $4)`, [id, what, pct, WHY]); };
const goBack = (id) => [`select horsegpt.mini_app_manage($1, 'go_back')`, [id]];
await check("a version staff paused never comes back without a check: not by the maker, not as the one before", async () => {
  const maker = await member(), other = await member(), staff = await admin(), id = await live(maker, staff);
  await staffDo(staff, id, "pause");
  await save(maker, id, { name: "Fixed list" }); await send(maker, id); await decide(staff, id, true, 1);
  expect((await open(other, id))?.name === "Fixed list", "a share of members still gets the paused version");
  await me(maker); await mustFail(...goBack(id), /can't be done now/);
  await save(maker, id, { name: "Third list" }); await send(maker, id); await decide(staff, id, true); await staffDo(staff, id, "pause");
  await me(maker); await mustFail(...goBack(id), /can't be done now/);
  expect((await open(other, id)) === null, "the maker changed an app staff have paused");
});

await check("while a version is out to a share only, the next one keeps the version the rest have", async () => {
  const maker = await member(), other = await member(), staff = await admin(), id = await live(maker, staff);
  await save(maker, id, { name: "Bad list" }); await send(maker, id); await decide(staff, id, true); await staffDo(staff, id, "rollout", 0);
  await save(maker, id, { name: "Good list" }); await send(maker, id); await decide(staff, id, true, 50); await staffDo(staff, id, "rollout", 0);
  expect((await open(other, id)).name === HEAD.name, "the version staff held back went out");
  await me(maker); await db.query(...goBack(id));
  expect((await open(other, id)).name === HEAD.name, "the maker put back the version staff held back");
});

await check("nobody but the member reads or changes their entries, staff and maker included", async () => {
  const maker = await member(), user = await member(), staff = await admin(), id = await live(maker, staff), e = await entry(user, id, { bales: 4, sneaky: "x" });
  await me(user);
  const [row] = await rows(`select data from horsegpt.mini_app_entries where id = $1`, [e]);
  expect(JSON.stringify(row.data) === '{"bales":4}', "kept a box the app doesn't have");
  for (const who of [maker, staff]) { await me(who); expect((await rows(`select 1 from horsegpt.mini_app_entries where id = $1`, [e])).length === 0, "somebody else reads it"); }
  await me(maker); await mustFail(`select horsegpt.mini_app_entry_save($1, $2, '{"bales":9}')`, [id, e], /HG_NOT_FOUND/);
  await me(user);
  await mustFail(`select horsegpt.mini_app_entry_save($1, null, '{}')`, [id], /fill in Bales/);
  await mustFail(`select horsegpt.mini_app_entry_save($1, null, '{"bales":"four"}')`, [id], /Bales must be a number/);
  await mustFail(`insert into horsegpt.mini_app_entries (mini_app_id, user_id, data) values ($1, $2, '{}')`, [id, user], /permission denied/);
});

await check("a horse box takes only a horse the member can see", async () => {
  const maker = await member(), user = await member(), staff = await admin(), id = await live(maker, staff);
  await me(maker);
  const h = await one(`insert into horsegpt.animals (owner_id, name, visibility) values ($1, 'Private Dun', 'private') returning id`, [maker]);
  await me(user);
  await mustFail(`select horsegpt.mini_app_entry_save($1, null, $2)`, [id, JSON.stringify({ bales: 1, horse: { id: h.id, name: "x" } })], /HG_BAD_VALUE: horse/);
});

await check("an older entry keeps the horse it names after that horse is gone from the member's view", async () => {
  const maker = await member(), user = await member(), staff = await admin(), id = await live(maker, staff);
  await me(user);
  const h = await one(`insert into horsegpt.animals (owner_id, name, visibility) values ($1, 'Sold Bay', 'private') returning id`, [user]), horse = { id: h.id, name: "Sold Bay" };
  const e = await entry(user, id, { bales: 1, horse });
  await asOwner(); await db.query(`update horsegpt.animals set owner_id = $2 where id = $1`, [h.id, maker]);
  await entry(user, id, { bales: 2, horse }, e);
  const [row] = await rows(`select data from horsegpt.mini_app_entries where id = $1`, [e]);
  expect(row.data.bales === 2 && row.data.horse.id === h.id, JSON.stringify(row.data));
  await mustFail(`select horsegpt.mini_app_entry_save($1, null, $2)`, [id, JSON.stringify({ bales: 1, horse })], /HG_BAD_VALUE: horse/);
});

await check("an app taken away keeps what members saved, and they can still delete it", async () => {
  const maker = await member(), user = await member(), staff = await admin(), id = await live(maker, staff); await entry(user, id, { bales: 2 });
  await me(maker); await db.query(`select horsegpt.mini_app_manage($1, 'delete')`, [id]);
  expect((await open(user, id)) === null && (await open(maker, id)) === null, "still open");
  await me(user);
  const [kept] = await rows(`select * from horsegpt.my_mini_app_data()`);
  expect(kept?.id === id && kept.state === "closed" && Number(kept.entries) === 1, JSON.stringify(kept));
  await db.query(`select horsegpt.mini_app_entry_delete($1)`, [id]);
  expect((await rows(`select * from horsegpt.my_mini_app_data()`)).length === 0, "not deleted");
});

await check("an app taken away while it waits leaves the list to check, and can't be passed back in", async () => {
  const maker = await member(), user = await member(), staff = await admin(), id = await live(maker, staff); await entry(user, id, { bales: 2 });
  await save(maker, id, { tagline: "One more change" }); await send(maker, id);
  const v = await waitingRow(staff, id);
  await me(maker); await db.query(`select horsegpt.mini_app_manage($1, 'delete')`, [id]);
  expect((await waitingRow(staff, id)) === undefined, "still waiting");
  await mustFail(...pass(v, v.mark), /HG_NOT_OPEN/);
});

await check("deleting a maker's account keeps what other members saved, until they delete it themselves", async () => {
  const maker = await member(), user = await member(), staff = await admin(), id = await live(maker, staff), unused = await live(maker, staff);
  await entry(user, id, { bales: 2 }); const e = await entry(user, id, { bales: 3 }); await entry(maker, id, { bales: 9 }); await entry(maker, unused, { bales: 1 });
  await save(maker, id, { tagline: "Waiting when the account went" }); await send(maker, id);
  await asOwner(); await db.query(`delete from auth.users where id = $1`, [maker]);
  const left = await rows(`select id, owner_id, state from horsegpt.mini_apps where id = any($1)`, [[id, unused]]);
  expect(left.length === 1 && left[0].id === id && left[0].owner_id === null && left[0].state === "removed", JSON.stringify(left));
  expect((await rows(`select 1 from core.event_dlq where payload ->> 'id' = any($1)`, [[id, unused]])).length === 0, "the graph lost track of it");
  expect((await open(user, id)) === null && (await waitingRow(staff, id)) === undefined, "still open");
  await mustFail(`select horsegpt.admin_mini_app_set($1, 'resume', null, $2)`, [id, WHY], /HG_BAD_VALUE/);
  await me(user);
  const [kept] = await rows(`select * from horsegpt.my_mini_app_data()`);
  expect(kept?.id === id && kept.state === "closed" && Number(kept.entries) === 2, JSON.stringify(kept));
  expect((await rows(`select data from horsegpt.mini_app_entries where mini_app_id = $1`, [id])).length === 2, "can't read them to download");
  await db.query(`select horsegpt.mini_app_entry_delete($1, $2)`, [id, e]);
  expect((await rows(`select * from horsegpt.my_mini_app_data()`)).length === 1, "gone too early");
  await db.query(`select horsegpt.mini_app_entry_delete($1)`, [id]); await asOwner();
  expect((await rows(`select 1 from horsegpt.mini_apps where id = $1`, [id])).length === 0, "an empty app with no owner stays behind");
});

await check("changing an old entry keeps what it holds from a box the app has lost", async () => {
  const maker = await member(), user = await member(), staff = await admin();
  const two = [...BLOCKS, { type: "field", key: "note", label: "Note", kind: "text" }], id = await save(maker, null, {}, two); await send(maker, id); await decide(staff, id, true);
  const e = await entry(user, id, { bales: 4, note: "Third cutting" });
  await save(maker, id); await send(maker, id); await decide(staff, id, true);
  await entry(user, id, { bales: 5, note: "typed over", sneaky: "x" }, e);
  const [row] = await rows(`select data from horsegpt.mini_app_entries where id = $1`, [e]);
  expect(row.data.bales === 5 && row.data.note === "Third cutting" && !("sneaky" in row.data), JSON.stringify(row.data));
});

await check("every app in the list has its own switch", async () => {
  await asOwner();
  const none = await rows(`select a.app_key from horsegpt.app_catalog a left join horsegpt.feature_flags f on f.key = 'app_' || replace(a.app_key, '-', '_') where f.key is null`);
  expect(none.length === 0, JSON.stringify(none));
});

await check("staff can pause an app, and the maker can't open it again without a check", async () => {
  const maker = await member(), user = await member(), staff = await admin(), id = await live(maker, staff);
  await me(staff); await db.query(`select horsegpt.admin_mini_app_set($1, 'pause', null, $2)`, [id, WHY]);
  expect((await open(user, id)) === null, "still open");
  await me(maker); await mustFail(`select horsegpt.mini_app_manage($1, 'resume')`, [id], /HG_BAD_VALUE/);
  await flag("mini_app_review", false); await save(maker, id, { tagline: "Trying again" });
  expect((await send(maker, id)) === "in_review", "went round staff"); await flag("mini_app_review", true);
});

await check("a copy is the member's own, and only when the maker allows it", async () => {
  const maker = await member(), user = await member(), staff = await admin(), id = await live(maker, staff);
  await me(user);
  const copy = (await one(`select horsegpt.mini_app_copy($1) id`, [id])).id;
  expect((await open(user, copy)).mine && (await open(maker, copy)) === null, "the copy isn't private");
  await save(maker, id, { can_copy: false }); await me(user);
  await mustFail(`select horsegpt.mini_app_copy($1)`, [id], /HG_NOT_FOUND|HG_BAD_VALUE|HG_NOT_ALLOWED/);
});

await check("one review each, never of your own app; staff can hide one and it stays hidden", async () => {
  const maker = await member(), user = await member(), other = await member(), staff = await admin(), id = await live(maker, staff), key = `mini-${id}`;
  await me(maker); await mustFail(`select horsegpt.app_review_save($1, 5, 'Mine')`, [key], /your own app/);
  await me(user); await db.query(`select horsegpt.app_review_save($1, 2, 'Bad words')`, [key]); await db.query(`select horsegpt.app_review_save($1, 4, 'Worse words')`, [key]);
  await me(other);
  const seen = await rows(`select * from horsegpt.app_reviews_for($1)`, [key]);
  expect(seen.length === 1 && seen[0].stars === 4, "two reviews from one member");
  await db.query(`select horsegpt.app_report('review', $1, 'spam')`, [seen[0].id]);
  await me(staff);
  const [report] = (await rows(`select * from horsegpt.admin_app_reports()`)).filter((r) => r.words === "Worse words");
  await db.query(`select horsegpt.admin_app_report_close($1, true, $2)`, [report.id, WHY]);
  await me(user); await db.query(`select horsegpt.app_review_delete($1)`, [key]); await db.query(`select horsegpt.app_review_save($1, 5, 'Back again')`, [key]);
  await me(other); expect((await rows(`select * from horsegpt.app_reviews_for($1)`, [key])).length === 0, "a hidden review came back");
});

await check("staff don't settle a report about their own app or review while somebody else on staff could", async () => {
  const mine = await admin(), other = await admin(), user = await member(), id = await live(mine, other), key = `mini-${id}`;
  await me(user);
  await db.query(`select horsegpt.app_report('mini_app', $1, 'spam')`, [id]);
  await db.query(`select horsegpt.app_review_save($1, 1, 'No good')`, [key]);
  await me(mine); await db.query(`select horsegpt.app_review_save('money', 5, 'Mine')`);
  const [bad] = await rows(`select id from horsegpt.app_reviews_for($1)`, [key]);
  await db.query(`select horsegpt.app_report('review', $1, 'spam')`, [bad.id]);
  await me(user);
  const [own] = await rows(`select id from horsegpt.app_reviews_for('money') where words = 'Mine'`);
  await db.query(`select horsegpt.app_report('review', $1, 'spam')`, [own.id]);
  await me(mine);
  const list = await rows(`select * from horsegpt.admin_app_reports()`);
  expect(list.length === 3 && list.every((r) => r.needs_other === true), "not told to ask somebody else");
  for (const r of list) for (const hide of [true, false]) await mustFail(`select horsegpt.admin_app_report_close($1, $2, $3)`, [r.id, hide, WHY], /HG_NEEDS_OTHER/);
  await me(other);
  expect((await rows(`select * from horsegpt.admin_app_reports()`)).every((r) => r.needs_other === false), "the other person is held up too");
  await db.query(`select horsegpt.admin_app_report_close($1, false, $2)`, [list[0].id, WHY]);
  await asOwner(); await db.query(`delete from horsegpt.admins where user_id <> $1`, [mine]);
  await me(mine); await db.query(`select horsegpt.admin_app_report_close($1, false, $2)`, [list[1].id, WHY]);
});

await check("members can't read who on staff checked, hid, settled or changed something, and staff can't read an app nobody shared", async () => {
  const maker = await member(), staff = await admin(), id = await save(maker);
  for (const who of [maker, staff]) {
    await me(who);
    for (const [table, column] of [["mini_app_versions", "reviewed_by"], ["app_reviews", "hidden_by"], ["app_reports", "resolved_by"], ["app_catalog", "updated_by"]]) {
      await mustFail(`select ${column} from horsegpt.${table}`, [], /permission denied/);
    }
  }
  for (const table of ["mini_apps", "mini_app_versions"]) expect((await rows(`select id from horsegpt.${table}`)).length === 0, `staff read a draft in ${table}`);
  await me(maker); expect((await rows(`select id, blocks from horsegpt.mini_app_versions where mini_app_id = $1`, [id])).length === 1, "the maker can't read their own");
});

await check("a member's pinned apps come first in their own list, however few people use them", async () => {
  const maker = await member(), a = await save(maker, null, { name: "Aaa" }), z = await save(maker, null, { name: "Zzz" });
  await me(maker); await db.query(`select horsegpt.app_pins_save($1)`, [[`mini-${z}`]]);
  const got = await rows(`select id from horsegpt.mini_app_list('picked', null, 1)`);
  expect(got[0].id === z && a !== z, "the pinned app fell off the list");
});

await check("a blocked member's app and page apps don't show", async () => {
  const maker = await member(), user = await member(), staff = await admin(), id = await live(maker, staff);
  await me(maker); await db.query(`select horsegpt.app_choice_set('money', null, true)`);
  await me(user); expect((await rows(`select * from horsegpt.member_page_apps($1)`, [maker])).length === 1, "not on the page");
  await asOwner(); await db.query(`insert into horsegpt.blocks (blocker, blocked) values ($1, $2)`, [maker, user]);
  await me(user);
  expect((await open(user, id)) === null && (await rows(`select * from horsegpt.member_page_apps($1)`, [maker])).length === 0, "shows past a block");
});

await check("Admin's switches and limits hold in the database", async () => {
  const m = await member(); await flag("mini_apps", false); await me(m);
  await mustFail(`select horsegpt.mini_app_save(null, $1, $2)`, [JSON.stringify(HEAD), JSON.stringify(BLOCKS)], /HG_OFF/);
  await flag("mini_apps", true); await setting("mini_apps_max", 1); await save(m); await me(m);
  await mustFail(`select horsegpt.mini_app_save(null, $1, $2)`, [JSON.stringify(HEAD), JSON.stringify(BLOCKS)], /HG_TOO_MANY: apps/);
  await setting("mini_apps_max", 50); await me(m);
  expect((await one(`select horsegpt.mini_app_ai_turn() t`)).t === false, "the AI answers while its switch is off");
  await flag("mini_app_ai", true); await setting("mini_app_ai_per_day", 1); await me(m);
  expect((await one(`select horsegpt.mini_app_ai_turn() t`)).t === true && (await one(`select horsegpt.mini_app_ai_turn() t`)).t === false, "the daily limit");
});

await check("parts that aren't whole are refused", async () => {
  const m = await member(); await me(m);
  for (const bad of [[], [{ type: "script", text: "x" }], [{ type: "field", key: "A b", label: "x", kind: "text" }], [{ type: "link", label: "x", to: "https://bad.example" }], [{ type: "link", label: "x", to: "/api/export" }], [{ type: "link", label: "x", to: "/admin" }], [{ type: "link", label: "x" }], [{ type: "field", key: "a", label: "", kind: "text" }]]) {
    await mustFail(`select horsegpt.mini_app_save(null, $1, $2)`, [JSON.stringify(HEAD), JSON.stringify(bad)], /HG_BAD_VALUE: parts/);
  }
  await save(m, null, {}, [{ type: "link", label: "Barn", to: "/barn" }]);
});

await check("only the Owner marks an app's name approved, and an app members need stays in the list", async () => {
  const helper = await admin(); await me(helper);
  await mustFail(`select horsegpt.admin_app_save('money', '{"approval":"approved"}', $1)`, [WHY], /Only the Owner/);
  await mustFail(`select horsegpt.admin_app_save('safety', '{"in_store":false}', $1)`, [WHY], /has to stay/);
  await db.query(`select horsegpt.admin_app_save('money', '{"tagline":"Every dollar"}', $1)`, [WHY]);
  expect((await one(`select tagline from horsegpt.app_catalog where app_key = 'money'`)).tagline === "Every dollar", "not saved");
  await mustFail(`select horsegpt.admin_apps_order('{money}', $1)`, [WHY], /HG_STALE/);
});
await check("only the Owner changes the words that tell the AI how to put an app together", async () => {
  const helper = await admin(), body = await (async () => { await asOwner(); return (await one(`select body from horsegpt.prompts where key = 'apps.build' and active`)).body; })();
  await me(helper);
  await mustFail(`select horsegpt.admin_rule_set('prompt', 'apps.build', $1, $2)`, [JSON.stringify(`${body} Be kind.`), WHY], /HG_OWNER_ONLY/);
});

await check("Download my data has my picks, my apps, what I typed, my reviews and my reports, and never who checked them or what others typed", async () => {
  const maker = await member(), user = await member(), staff = await admin(), id = await live(maker, staff), key = `mini-${id}`;
  await entry(user, id, { bales: 7 }); await entry(maker, id, { bales: 3 });
  await me(user); await db.query(`select horsegpt.app_pins_save('{money,learn}')`); await db.query(`select horsegpt.app_review_save($1, 4, 'Good list')`, [key]);
  const copy = (await one(`select horsegpt.mini_app_copy($1) id`, [id])).id;
  await db.query(`select horsegpt.app_report('mini_app', $1, 'spam', 'Looks fake')`, [id]);
  await me(staff); const [r] = (await rows(`select * from horsegpt.admin_app_reports()`)).filter((x) => x.note === "Looks fake");
  await db.query(`select horsegpt.admin_app_report_close($1, false, $2)`, [r.id, WHY]);
  const mine = async (who) => { await me(who); return (await one(`select horsegpt.my_data_export() x`)).x; };
  const x = await mine(user), y = await mine(maker);
  expect(x.app_choices.filter((c) => c.pin_order).length === 2, JSON.stringify(x.app_choices));
  expect(x.made_app_entries.length === 1 && x.made_app_entries[0].data.bales === 7 && x.made_app_entries[0].app === HEAD.name, JSON.stringify(x.made_app_entries));
  expect(x.app_reviews.length === 1 && x.app_reviews[0].words === "Good list", JSON.stringify(x.app_reviews));
  expect(x.app_reports.length === 1 && x.app_reports[0].note === "Looks fake", JSON.stringify(x.app_reports));
  expect(x.apps_i_made.length === 1 && x.apps_i_made[0].id === copy && !("copied_from" in x.apps_i_made[0]), JSON.stringify(x.apps_i_made));
  expect(y.apps_i_made.length === 1 && y.apps_i_made[0].versions[0].blocks.length === BLOCKS.length, JSON.stringify(y.apps_i_made));
  expect(y.made_app_entries.length === 1 && y.made_app_entries[0].data.bales === 3 && y.app_reports.length === 0 && y.app_reviews.length === 0, "the maker's download has what others wrote");
  const lists = (d) => JSON.stringify([d.app_choices, d.apps_i_made, d.made_app_entries, d.app_reviews, d.app_reports]);
  expect(!lists(x).includes(staff) && !lists(x).includes(maker) && !lists(y).includes(staff) && !lists(y).includes(user), "it names somebody else");
});

await finish();
