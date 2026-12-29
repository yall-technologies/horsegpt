// Horse Health: links to records, notes that come back through them, and asks to see records.
// Usage: DATABASE_URL=postgres://... node supabase/test/rls_horse_health_links.mjs
import { check, db, mustFail, as, finish } from "./harness/rls-harness.mjs";
import { asOwner, cnt, eq, one, rows, world } from "./harness/barn_care-helpers.mjs";
import { add, audience, enter, flag, force, sees, server, setting } from "./harness/horse-health-helpers.mjs";

const link = async (w, o = {}) => {
  await enter(w.O);
  const path = `${w.O.id}/care-share/${Math.random().toString(36).slice(2)}.csv`;
  const id = (await one("select horsegpt.health_share_add($1, $2, now() + interval '3 days', 'For the vet', $3, true) i", [w.dash, path, o.files ?? []])).i;
  return { id, path };
};
const open = async (path) => { await server(); return (await one("select horsegpt.health_share_open($1) o", [path])).o; };

await check("a link counts who opened it, takes notes up to Admin's number, and a kept note is a vet visit", async () => {
  const w = await world(), l = await link(w);
  eq((await open(l.path)).open, true, "opens");
  await setting("health_share_notes_max", 1); await server();
  const say = async () => { await server(); return (await one("select horsegpt.health_share_note($1, 'Sample Vet', 'Sample Clinic', 'Looks sound') k", [l.path])).k; };
  eq([await say(), await say()], [true, false], "one note");
  eq((await open(l.path)).notes, false, "note box closed");
  await enter(w.O);
  eq(await cnt("select count(*) n from horsegpt.health_share_views where share_id = $1", [l.id]), 2, "views");
  const n = await one("select id from horsegpt.health_share_notes where share_id = $1", [l.id]);
  await db.query("select horsegpt.health_share_note_keep($1)", [n.id]);
  eq((await one("select kind, details ->> 'findings' f, details ->> 'givenBy' who, title ~ 'Sample' named from horsegpt.care_records where animal_id = $1", [w.dash])),
    { kind: "vet_visit", f: "Looks sound", who: "Sample Vet, Sample Clinic", named: false }, "kept, with the name in the details only");
  eq(await cnt("select count(*) n from horsegpt.notifications where kind = 'health_note'"), 1, "told");
  await enter(w.V); eq([await cnt("select count(*) n from horsegpt.health_shares"), await cnt("select count(*) n from horsegpt.health_share_views")], [0, 0], "nobody else's business");
  await mustFail("select horsegpt.health_share_open($1)", [l.path], /permission denied/);
});

await check("the owner sees and ends every link to the horse, whoever made it", async () => {
  const w = await world();
  await enter(w.V);
  const id = (await one("select horsegpt.health_share_add($1, $2, now() + interval '3 days') i", [w.dash, `${w.V.id}/care-share/a.csv`])).i;
  await enter(w.S); eq(await cnt("select count(*) n from horsegpt.health_shares"), 0, "not the barn"); await mustFail("select horsegpt.health_share_end($1)", [id], /HG_NOT_FOUND/);
  await open(`${w.V.id}/care-share/a.csv`);
  await enter(w.O); eq([await cnt("select count(*) n from horsegpt.health_shares"), await cnt("select count(*) n from horsegpt.health_share_views")], [1, 1], "the owner sees it and who opened it");
  await db.query("select horsegpt.health_share_end($1)", [id]);
  eq((await open(`${w.V.id}/care-share/a.csv`)).open, false, "ended");
});

await check("after a sale the buyer reads and ends none of the last owner's links; the seller keeps their own list", async () => {
  const w = await world(), l = await link(w); await open(l.path);
  await force("update horsegpt.animals set owner_id = $2, farm_id = null where id = $1", [w.dash, w.X.id]);
  const seen = async () => [await cnt("select count(*) n from horsegpt.health_shares"), await cnt("select count(*) n from horsegpt.health_share_views")];
  await enter(w.X); eq(await seen(), [0, 0], "the buyer"); await mustFail("select horsegpt.health_share_end($1)", [l.id], /HG_NOT_FOUND/);
  await enter(w.O); eq(await seen(), [1, 1], "the seller"); eq((await one("select horsegpt.can_see_horse($1, 'health') s", [w.dash])).s, false, "so the app says it ended");
  await db.query("select horsegpt.health_share_end($1)", [l.id]);
});

await check("a link lasts no longer than Admin's longest choice", async () => {
  const w = await world(), make = (time) => ["select horsegpt.health_share_add($1, $2, now() + $3::interval)", [w.dash, `${w.O.id}/care-share/${time}.csv`, time]];
  await enter(w.O); await db.query(...make("720 hours"));
  await mustFail(...make("722 hours"), /HG_BAD_TIME/); await mustFail(...make("10 years"), /HG_BAD_TIME/);
  await setting("health_share_choices", "1, 24"); await enter(w.O); await mustFail(...make("48 hours"), /HG_BAD_TIME/); await db.query(...make("24 hours"));
});

await check("a link stops when taken back, when time is up, when the horse is sold and when switched off", async () => {
  const w = await world(), [a, b, c, d] = [await link(w), await link(w), await link(w), await link(w)];
  await enter(w.O); await db.query("select horsegpt.health_share_end($1)", [a.id]); eq((await open(a.path)).open, false, "taken back");
  await asOwner(); await db.query("update horsegpt.health_shares set expires_at = now() - interval '1 minute' where id = $1", [b.id]); eq((await open(b.path)).open, false, "time up");
  await flag("health_share_links", false); eq((await open(d.path)).open, false, "off"); await flag("health_share_links", true);
  eq((await open(c.path)).open, true, "still open");
  await force("update horsegpt.animals set owner_id = $2, farm_id = null where id = $1", [w.dash, w.X.id]);
  eq((await open(c.path)).open, false, "sold");
  eq((await open("nobody/care-share/x.csv")).known, false, "older links have no row");
});

await check("links: not somebody else's horse, folder or file, and no more than Admin's number", async () => {
  const w = await world();
  await enter(w.X); await mustFail("select horsegpt.health_share_add($1, $2, now() + interval '1 day')", [w.dash, `${w.X.id}/care-share/a.csv`], /HG_NOT_YOURS/);
  await enter(w.O); await mustFail("select horsegpt.health_share_add($1, $2, now() + interval '1 day')", [w.dash, `${w.X.id}/care-share/a.csv`], /HG_NOT_YOURS/);
  await mustFail("select horsegpt.health_share_add($1, $2, now() + interval '1 day', null, $3)", [w.dash, `${w.O.id}/care-share/a.csv`, [`${w.X.id}/secret.jpg`]], /HG_NOT_YOURS/);
  await setting("health_shares_max", 1); await link(w);
  await mustFail("select horsegpt.health_share_add($1, $2, now() + interval '1 day')", [w.dash, `${w.O.id}/care-share/b.csv`], /HG_RATE_LIMIT/);
});

await check("a member under 18 can make a link, but nobody can write back through it", async () => {
  const w = await world();
  await force("update horsegpt.accounts set is_18_plus = false where user_id = $1", [w.O.id]);
  const l = await link(w);
  eq((await open(l.path)).notes, false, "no note box");
});

await check("asking to see records: the owner says yes for a number of days, and it ends by itself", async () => {
  const w = await world(), r = await (async () => { await enter(w.O); await db.query("update horsegpt.animals set visibility = 'members' where id = $1", [w.dash]); return add(w.dash, "injury", "health"); })();
  await enter(w.X); eq(await sees(r.record_id), 0, "before");
  const q = (await one("select horsegpt.health_ask($1, 'buying') i", [w.dash])).i;
  await mustFail("select horsegpt.health_ask($1, 'buying')", [w.dash], /HG_ALREADY/);
  await mustFail("select horsegpt.health_ask_answer($1, true, 30)", [q], /HG_NOT_FOUND/);
  await enter(w.V); await mustFail("select horsegpt.health_ask_answer($1, true, 30)", [q], /HG_NOT_FOUND/);
  await enter(w.O); await db.query("select horsegpt.health_ask_answer($1, true, 30)", [q]);
  await enter(w.X); eq(await sees(r.record_id), 1, "after yes");
  await mustFail("select horsegpt.care_record_remove($1)", [r.record_id], /HG_NOT_YOURS/);
  await asOwner(); await db.query("update horsegpt.horse_shares set expires_at = now() - interval '1 minute' where animal_id = $1 and user_id = $2", [w.dash, w.X.id]);
  await enter(w.X); eq(await sees(r.record_id), 0, "time up");
});

await check("a yes to somebody who has the horse shared already ends by itself, and leaves their share as it was", async () => {
  const w = await world();
  await enter(w.O); await db.query("update horsegpt.animals set visibility = 'members' where id = $1", [w.dash]);
  const r = await add(w.dash, "injury", "health");
  const share = () => asOwner().then(() => one("select role, can_edit, can_see_money, expires_at, revoked_at, can_see_health, health_until::date - current_date as days from horsegpt.horse_shares where animal_id = $1 and user_id = $2", [w.dash, w.X.id]));
  const yes = async (days) => { await enter(w.X); const q = (await one("select horsegpt.health_ask($1, 'buying') i", [w.dash])).i; await enter(w.O); await db.query("select horsegpt.health_ask_answer($1, true, $2)", [q, days]); };
  await enter(w.O); await db.query("insert into horsegpt.horse_shares (animal_id, user_id, role, can_see_health, can_edit, can_see_money, granted_by) values ($1, $2, 'trainer', false, true, true, $3)", [w.dash, w.X.id, w.O.id]);
  await yes(30);
  eq(await share(), { role: "trainer", can_edit: true, can_see_money: true, expires_at: null, revoked_at: null, can_see_health: true, days: 30 }, "only health changed");
  await enter(w.X); eq([await sees(r.record_id), (await one("select horsegpt.can_edit_horse($1, 'health') h, horsegpt.can_edit_horse($1, 'training') t", [w.dash]))], [1, { h: false, t: true }], "looks, never changes");
  await asOwner(); await db.query("update horsegpt.horse_shares set health_until = now() - interval '1 minute' where user_id = $1", [w.X.id]);
  await enter(w.X); eq([await sees(r.record_id), (await one("select horsegpt.can_see_horse($1, 'training') t", [w.dash])).t], [0, true], "health ends, the share stays");
  await enter(w.O); eq((await rows("select can_see_health h from horsegpt.horse_share_list($1) where id = $2", [w.dash, w.X.id])).map((x) => x.h), [false], "the owner's list says so");
  await yes(90); eq((await share()).days, 90, "asked again");
  await enter(w.O); const { code } = await one("select code from horsegpt.care_invite_create(null, 'vet', p_animal => $1, p_can_see_health => true)", [w.dash]);
  await enter(w.X); await db.query("select horsegpt.care_invite_accept($1)", [code]);
  eq((await share()).days, null, "an invite is a share of its own");
});

await check("a yes never lasts longer than Admin's longest choice, and a share that ended starts afresh", async () => {
  const w = await world();
  await enter(w.O); await db.query("update horsegpt.animals set visibility = 'members' where id = $1", [w.dash]);
  await db.query("insert into horsegpt.horse_shares (animal_id, user_id, role, can_see_health, can_edit, can_see_money, granted_by, expires_at) values ($1, $2, 'trainer', false, true, true, $3, now() - interval '1 day')", [w.dash, w.X.id, w.O.id]);
  await enter(w.X); const q = (await one("select horsegpt.health_ask($1, 'buying') i", [w.dash])).i;
  await enter(w.O); await mustFail("select horsegpt.health_ask_answer($1, true, 3650)", [q], /HG_BAD_TIME/);
  await db.query("select horsegpt.health_ask_answer($1, true, 30)", [q]);
  eq(await one("select role, can_edit, can_see_money, expires_at::date - current_date d, health_until from horsegpt.horse_shares where user_id = $1", [w.X.id]), { role: "other", can_edit: false, can_see_money: false, d: 30, health_until: null }, "afresh");
});

await check("asks: a day's limit, a private horse and a no", async () => {
  const w = await world();
  await enter(w.X); await mustFail("select horsegpt.health_ask($1, 'buying')", [w.dash], /HG_NOT_FOUND/);
  await enter(w.O); await db.query("update horsegpt.animals set visibility = 'members' where id = $1", [w.dash]);
  await setting("health_asks_per_day", 1); await enter(w.X);
  const q = (await one("select horsegpt.health_ask($1, 'other') i", [w.dash])).i;
  await enter(w.O); await db.query("select horsegpt.health_ask_answer($1, false)", [q]);
  await enter(w.X); eq(await cnt("select count(*) n from horsegpt.horse_shares"), 0, "no share");
  await mustFail("select horsegpt.health_ask($1, 'other')", [w.dash], /HG_DAILY_LIMIT/);
});

await check("a link somebody else made stops when the owner shuts a group; the owner's own goes on", async () => {
  const w = await world(), own = await link(w);
  const make = async () => { await enter(w.V); const path = `${w.V.id}/care-share/${Math.random().toString(36).slice(2)}.csv`; await db.query("select horsegpt.health_share_add($1, $2, now() + interval '3 days', null, '{}', true)", [w.dash, path]); return path; };
  const first = await make();
  eq((await open(first)).open, true, "before");
  for (const group of ["medical", "regimens", "feed", "papers"]) {
    await audience(w, group, "owner");
    eq([(await open(first)).open, (await open(own.path)).open], [false, true], group);
    await server(); eq((await one("select horsegpt.health_share_note($1, 'Sample Vet', null, 'x') k", [first])).k, false, "no note either");
    await audience(w, group, "team"); eq((await open(first)).open, true, "open again");
  }
  await audience(w, "feed", "owner"); const later = await make(); eq((await open(later)).open, true, "made after: it never held that group");
  await audience(w, "papers", "owner"); eq((await open(later)).open, false, "another group shut since");
});

await finish();
