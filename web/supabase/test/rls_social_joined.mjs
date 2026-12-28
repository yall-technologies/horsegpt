// The social feed's second part next to Messages, the parent's settings and mutes: the rules of one hold in the other. Made-up people.
// Usage: DATABASE_URL=postgres://... node supabase/test/rls_social_joined.mjs
import { randomUUID } from "node:crypto";
import { as, asOwner, check, db, finish, mustFail } from "./harness/rls-harness.mjs";
import { birthDate, linkParent, member } from "./harness/profiles_social-helpers.mjs";
import { befriend, enter, group, ids, same, val } from "./harness/social-helpers.mjs";

const run = async (uid, sql, args = []) => { await enter(uid); return val(sql, args); };
const list = async (uid, sql, args = []) => { await enter(uid); return (await db.query(sql, args)).rows; };
const flag = async (key, on) => { await asOwner(); await db.query("update horsegpt.feature_flags set enabled = $2 where key = $1", [key, on]); };
const more = async (uid, extras, post = {}) => { const id = randomUUID(); await run(uid, "select horsegpt.post_write_more($1)", [{ id, body: "Sample words", audience: "everyone", ...post, extras }]); return id; };
const mute = async (uid, who) => { await enter(uid); await db.query("insert into horsegpt.mutes (target_kind, target_id) values ('member', $1)", [who]); };
const SEND = "select horsegpt.msg_send($1, $2, '{}')", CHAT = "select body from horsegpt.msg_list($1)", INBOX = "select id from horsegpt.msg_inbox('main', null, null) as x (id) where id = $1";
const pays = async (fan, owner) => { await asOwner(); await db.query("insert into horsegpt.learn_memberships (member_id, creator_id, monthly_cents, status, started_at, current_period_end) values ($1, $2, 900, 'active', now(), now() + interval '30 days')", [fan, owner]); };

await check("the chat of a group for paying members closes to whoever stopped paying, in Messages too, and opens again when they pay", async () => {
  const [owner, helper, fan] = [await member(), await member(), await member()], g = await group(owner, { people: [helper, fan] });
  await asOwner(); await db.query("update horsegpt.group_members set role = 'admin' where group_id = $1 and user_id = $2", [g, helper]); await db.query("update horsegpt.group_members set joined_at = now() - interval '1 day' where group_id = $1", [g]);
  await flag("social_memberships", true); await enter(owner); await db.query("select horsegpt.learn_creator_plan_set(900, 'Weekly training notes', true)");
  await run(owner, "select horsegpt.group_more_set($1, true, false, '{}')", [g]); await pays(fan, owner);
  const state = async (u) => { await enter(u); const seen = (await db.query("select * from horsegpt.msg_inbox('main', null, null)")).rows.some((r) => Object.values(r).includes(g)); return [seen, await val("select horsegpt.msg_kind($1)", [g])]; };
  const told = async () => { await asOwner(); return val("select count(*)::int from horsegpt.notifications where user_id = $1 and ref_id = $2", [fan, g]); };
  const unread = async (u) => (await list(u, "select unread from horsegpt.my_groups() where id = $1", [g]))[0].unread;
  await run(owner, SEND, [g, "Practice at six"]);
  same([await state(fan), (await list(fan, CHAT, [g])).map((r) => r.body), await unread(fan)], [[true, "group"], ["Practice at six"], 1], "while paying");
  await asOwner(); await db.query("update horsegpt.learn_memberships set status = 'canceled' where member_id = $1", [fan]);
  const before = await told(); await run(owner, SEND, [g, "For who pays"]);
  same([await state(fan), await told() - before, await unread(fan)], [[false, null], 0, 0], "after it lapsed");
  await enter(fan); let read = []; try { await db.query("savepoint s"); read = (await db.query(CHAT, [g])).rows; } catch { await db.query("rollback to savepoint s"); } same(read, [], "nothing to read");
  await enter(fan); await mustFail(SEND, [g, "Let me in"], /HG_/);
  same([await state(owner), await state(helper)], [[true, "group"], [true, "group"]], "its owner and admins stay");
  await asOwner(); await db.query("update horsegpt.learn_memberships set status = 'active' where member_id = $1", [fan]);
  same([await state(fan), (await list(fan, CHAT, [g])).length], [[true, "group"], 2], "paying again");
});

await check("a group that isn't for paying members keeps its chat as it was", async () => {
  const [owner, pal] = [await member(), await member()], g = await group(owner, { people: [pal] });
  await run(owner, SEND, [g, "Hello all"]); same((await list(pal, CHAT, [g])).map((r) => r.body), ["Hello all"], "read"); await run(pal, SEND, [g, "Hello back"]);
});

await check("a parent who turns private messages off closes shared folders with others too, not their own", async () => {
  const [adult, mum, teen, pal] = [await member(), await member(), await member({ is_18_plus: false, birth_date: birthDate(15) }), await member({ is_18_plus: false, birth_date: birthDate(15) })];
  await asOwner(); await linkParent(mum, teen); for (const p of [adult, mum, pal]) await befriend(p, teen);
  const PERSON = "select horsegpt.set_person($1, $2, true)", SETS = "select name from horsegpt.set_cards('folder', null, $1)", folder = (u, n) => run(u, "select horsegpt.set_save('folder', $1, 'Private words')", [n]);
  const [his, hers, own] = [await folder(adult, "His"), await folder(mum, "Hers"), await folder(teen, "Own")];
  await run(adult, PERSON, [his, teen]); await run(mum, PERSON, [hers, teen]); await run(teen, PERSON, [own, pal]);
  const open = async () => [(await list(teen, SETS, [his])).length, (await list(teen, SETS, [hers])).length, (await list(teen, SETS, [own])).length, (await list(pal, SETS, [own])).length];
  same(await open(), [1, 1, 1, 1], "before");
  await run(mum, "select horsegpt.guardian_msg_rules_set($1, true, false)", [teen]);
  same(await open(), [0, 1, 1, 0], "after");
  const next = await folder(adult, "Next"); await enter(adult); await mustFail(PERSON, [next, teen], /HG_FOLDER_AGE/);
  await run(mum, PERSON, [await folder(mum, "Another"), teen]);
  await run(mum, "select horsegpt.guardian_msg_rules_set($1, false, false)", [teen]); same(await open(), [1, 1, 1, 1], "turned back on");
});

await check("somebody I muted is not in the lists of lives, recommendations, posts on a listing, the map or open podcasts either; their own page still shows them", async () => {
  const [loud, me, other] = [await member(), await member(), await member()];
  await asOwner(); const ad = await val("insert into horsegpt.listings (seller_id, kind, title, status) values ($1, 'tack', 'Sample saddle', 'active') returning id", [loud]);
  const live = await more(loud, { live: { kind: "sound", starts_at: new Date().toISOString() } }), tip = await more(loud, { recommends: true }), sale = await more(loud, { listing: ad });
  await more(loud, { lat: 35.1, lng: -101.1 }, { place: "Sample Arena" }); await asOwner(); await db.query("update horsegpt.post_extras set listing_id = $2 where post_id = $1", [sale, ad]);
  const show = await run(loud, "select horsegpt.set_save('podcast', 'Sample show')"); await run(loud, "select horsegpt.set_put($1, $2, true)", [show, await more(loud, {})]);
  await asOwner(); const state = await val("select horsegpt.live_state(l) from horsegpt.post_lives l where l.post_id = $1", [live]);
  const all = async (u) => [(await ids(u, "lives", { key: state })).includes(live), (await ids(u, "recommend")).includes(tip), (await ids(u, "listing", { ref: ad })).includes(sale),
    (await list(u, "select name from horsegpt.map_spots(35, -102, 36, -101) where kind = 'post'")).length > 0, (await list(u, "select id from horsegpt.set_cards('podcast')")).some((r) => r.id === show)];
  same(await all(me), [true, true, true, true, true], "before");
  await mute(me, loud);
  same([await all(me), await all(other), await all(loud)], [[false, false, false, false, false], [true, true, true, true, true], [true, true, true, true, true]], "after");
  same([(await ids(me, "author", { ref: loud })).includes(tip), (await list(me, "select id from horsegpt.set_cards('podcast', $1)", [loud])).length, (await list(me, "select id from horsegpt.set_cards('podcast', null, $1)", [show])).length], [true, 1, 1], "asked for by name");
  await flag("mute_everywhere", false); same(await all(me), [true, true, true, true, true], "with Admin's switch off");
});

await check("muting somebody, or asking to see less of them, tells nobody that they wrote a post without a name", async () => {
  const [boss, writer, reader] = [await member(), await member(), await member()], g = await group(boss, { people: [writer, reader] });
  await run(boss, "select horsegpt.group_more_set($1, false, true, '{}')", [g]);
  const secret = await more(writer, { anonymous: true }, { audience: "group", ref: g }), named = await more(writer, {}, { audience: "group", ref: g });
  const seen = async () => { const out = []; for (const tab of ["following", "for_you", "groups"]) { try { await db.query("savepoint t"); const l = await ids(reader, tab); out.push([tab, l.includes(secret), l.includes(named)]); } catch { await db.query("rollback to savepoint t"); } } return out; };
  const before = await seen(); if (!before.some((x) => x[1] && x[2])) throw new Error(`no feed shows both: ${JSON.stringify(before)}`);
  await mute(reader, writer); const after = await seen();
  same(after.map((x) => x[1]), before.map((x) => x[1]), "the post without a name stays put"); same(after.some((x) => x[2]), false, "the one with a name goes");
  await enter(reader); await db.query("delete from horsegpt.mutes where target_id = $1", [writer]);
  for (const how of ["snooze", "hide"]) { await run(reader, "select horsegpt.feed_choice_set($1, 'member', $2, true)", [how, writer]); const l = await seen(); same([l.map((x) => x[1]), l.some((x) => x[2])], [before.map((x) => x[1]), false], how); await run(reader, "select horsegpt.feed_choice_set($1, 'member', $2, false)", [how, writer]); }
});
await finish();
