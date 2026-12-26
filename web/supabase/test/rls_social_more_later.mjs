// What a post carries follows the rules of the day it goes up, and a member's own copy of their data holds it. Made-up people.
// Usage: DATABASE_URL=postgres://... node supabase/test/rls_social_more_later.mjs
import { randomUUID } from "node:crypto";
import { asOwner, check, db, finish } from "./harness/rls-harness.mjs";
import { birthDate, member, page } from "./harness/profiles_social-helpers.mjs";
import { befriend, enter, group, ids, rules, same, sees, setting, val } from "./harness/social-helpers.mjs";

const run = async (uid, sql, args = []) => { await enter(uid); return val(sql, args); };
const more = async (uid, extras, post = {}) => { const id = randomUUID(); await run(uid, "select horsegpt.post_write_more($1)", [{ id, body: "Sample words", audience: "everyone", ...post, extras }]); return id; };
const later = { state: "scheduled", publish_at: new Date(Date.now() + 3600e3).toISOString() };
const due = async (id, by) => { await asOwner(); await db.query("update horsegpt.posts set publish_at = now() - interval '1 minute' where id = $1", [id]); await run(by, "select horsegpt.posts_publish_due()"); };
const state = async (id) => { await asOwner(); return val("select state from horsegpt.posts where id = $1", [id]); };
const told = async (who, kind) => { await asOwner(); return Number(await val("select count(*) from horsegpt.notifications where user_id = $1 and kind = $2", [who, kind])); };
const allow = (boss, club, on) => run(boss, "select horsegpt.group_more_set($1, false, $2, '{}')", [club, on]);

await check("somebody a scheduled post was written with is asked on its day, once", async () => {
  const [me, pal, other] = [await member(), await member(), await member()]; await befriend(me, pal);
  const id = await more(me, { with: [pal] }, later);
  same(await told(pal, "coauthor_asked"), 0, "before its day");
  await due(id, other); same([await state(id), await told(pal, "coauthor_asked")], ["live", 1], "on its day");
  await run(me, "select horsegpt.post_do($1, 'archive')", [id]); await run(me, "select horsegpt.post_do($1, 'restore')", [id]);
  same(await told(pal, "coauthor_asked"), 1, "back again");
});

await check("a post without a name stays a draft when its group stopped taking them", async () => {
  const [boss, a, b] = [await member(), await member(), await member()], club = await group(boss, { people: [a, b] });
  await allow(boss, club, true);
  const post = { audience: "group", ref: club, ...later };
  const [first, second] = [await more(a, { anonymous: true }, post), await more(a, { anonymous: true }, post)];
  await due(first, b); same([await sees(b, first), await state(first)], [true, "live"], "while it does");
  await allow(boss, club, false); await due(second, b);
  same([await sees(b, second), await state(second), await told(a, "post_not_up")], [false, "draft", 1], "after");
});

await check("a link a post carries is looked at again when its group stopped taking links", async () => {
  const [boss, a, b] = [await member(), await member(), await member()], club = await group(boss, { people: [a, b] });
  const id = await more(a, { sticker: { kind: "link", label: "Look", url: "https://example.com" } }, { audience: "group", ref: club, ...later });
  await rules(boss, club, { links: true }); await due(id, b);
  same([await sees(b, id), await state(id)], [false, "draft"], "its day came");
});

await check("Recommended lists every recommendation I may see, and one page's alone", async () => {
  const [a, b, reader] = [await member(), await member(), await member()], farm = await page(a);
  const [tagged, plain] = [await more(b, { recommends: true }, { tags: [{ kind: "profile", id: farm }] }), await more(b, { recommends: true })];
  await more(b, { recommends: true }, { audience: "only_me" }); await more(b, {});
  same((await ids(reader, "recommend")).sort(), [tagged, plain].sort(), "all");
  await asOwner(); await db.query("insert into horsegpt.post_tags (post_id, tag_kind, tag_id) values ($1, 'profile', $2) on conflict do nothing", [tagged, farm]);
  same(await ids(reader, "recommend", { ref: farm }), [tagged], "one page's");
});

await check("the age for the map is the one set in Admin", async () => {
  const [older, younger, reader] = [await member({ is_18_plus: false, birth_date: birthDate(17) }), await member({ is_18_plus: false, birth_date: birthDate(14) }), await member()];
  await more(older, { lat: 35.1, lng: -101.1 }, { place: "Older rider's arena" }); await more(younger, { lat: 35.2, lng: -101.2 }, { place: "Younger rider's arena" });
  const spots = async () => { await enter(reader); return (await db.query("select name from horsegpt.map_spots(35, -102, 36, -101) where kind = 'post' order by 1")).rows.map((r) => r.name); };
  same(await spots(), [], "18"); await setting("checkin_map_min_age", 16); same(await spots(), ["Older rider's arena"], "16");
});

await check("My data holds what my posts carry, and nobody else's", async () => {
  const [me, other] = [await member(), await member()];
  const id = await more(me, { paid_with: "Sample Feed" }); await more(other, { paid_with: "Other Feed" });
  await run(me, "select horsegpt.links_save(null, $1::jsonb)", [JSON.stringify([{ label: "Entry form", url: "https://example.com/e" }])]);
  const mine = await run(me, "select horsegpt.my_data_export()");
  same([mine.post_extras.map((x) => x.post_id), mine.page_links.length, JSON.stringify(mine).includes("Other Feed"), Array.isArray(mine.groups_joined)], [[id], 1, false, true], "the download");
});
await finish();
