// What staff may and may not do with apps members made: the check before an app is shared, pausing, reports and reviews, and what each side keeps.
// Usage: DATABASE_URL=postgres://... node supabase/test/rls_app_store_checks.mjs
import { as, asOwner, check, db, finish, mustFail } from "./harness/rls-harness.mjs";
import { admin, expect, member, one, rows, WHY } from "./harness/staff-helpers.mjs";
import { BLOCKS, decide, entry, goBack, HEAD, live, me, open, pass, save, send, staffDo, waitingRow } from "./harness/app-store-helpers.mjs";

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
  await staffDo(other, id, "resume"); await save(mine, id, { name: "Second list" }); await send(mine, id); await decide(other, id, true, 10);
  await me(mine); await mustFail(`select horsegpt.admin_mini_app_set($1, 'rollout', 100, $2)`, [id, WHY], /HG_NEEDS_OTHER/);
  await staffDo(mine, id, "rollout", 5); await staffDo(other, id, "rollout", 100);
  await asOwner(); await db.query(`delete from horsegpt.admins where user_id <> $1`, [mine]);
  await save(mine, id, { tagline: "Only me on staff" }); await send(mine, id);
  expect((await decide(mine, id, true)) === "live", "the only person on staff is stuck");
});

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

await check("an older entry keeps the horse it names after that horse is gone from the member's view", async () => {
  const maker = await member(), user = await member(), staff = await admin(), id = await live(maker, staff);
  await me(maker);
  const h = await one(`insert into horsegpt.animals (owner_id, name, visibility) values ($1, 'Sold Bay', 'members') returning id`, [maker]), horse = { id: h.id, name: "Sold Bay" };
  const e = await entry(user, id, { bales: 1, horse });
  await me(maker); await db.query(`update horsegpt.animals set visibility = 'private' where id = $1`, [h.id]);
  await entry(user, id, { bales: 2, horse }, e);
  const [row] = await rows(`select data from horsegpt.mini_app_entries where id = $1`, [e]);
  expect(row.data.bales === 2 && row.data.horse.id === h.id, JSON.stringify(row.data));
  await mustFail(`select horsegpt.mini_app_entry_save($1, null, $2)`, [id, JSON.stringify({ bales: 1, horse })], /HG_BAD_VALUE: horse/);
});

await check("a closed account's stars leave the average, the same as its review leaves the list", async () => {
  const stays = await member(), goes = await member(), looks = await member();
  await me(stays); await db.query(`select horsegpt.app_review_save('money', 5, null)`);
  await me(goes); await db.query(`select horsegpt.app_review_save('money', 1, null)`);
  const money = async () => { await me(looks); return (await rows(`select stars::float, reviews::int from horsegpt.app_ratings() where app_key = 'money'`))[0]; };
  const before = await money();
  expect(before.stars === 3 && before.reviews === 2, JSON.stringify(before));
  await asOwner(); await db.query("set local session_replication_role = replica"); await db.query(`update horsegpt.accounts set status = 'closed' where user_id = $1`, [goes]); await db.query("set local session_replication_role = origin");
  const after = await money();
  expect(after.stars === 5 && after.reviews === 1, JSON.stringify(after));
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

await finish();
