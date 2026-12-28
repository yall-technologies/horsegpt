// The five functions Horse Health, Messages and Directory share (20261226190000): each app's lines work beside the others', and what was there before still does.
// Usage: DATABASE_URL=postgres://... node supabase/test/rls_health_messages_directory_joined.mjs
import { randomUUID } from "node:crypto";
import { asOwner, check, db, finish, mustFail } from "./harness/rls-harness.mjs";
import { business, enter, once, person, run, same, val } from "./harness/biz-helpers.mjs";
import { follow, send } from "./harness/messages-helpers.mjs";

const MERGE = "select horsegpt.horse_merge($1, $2)";
const horse = async (uid, name = "Sample Dusty Echo") => { await enter(uid); return val("insert into horsegpt.animals (name, visibility) values ($1, 'members') returning id", [name]); };
const mine = (uid) => once(uid, "my_data_export");
const put = async (sql, args) => { await asOwner(); return val(sql, args); };
/** Rows made by hand, past the guards that write in whoever is signed in. */
const force = async (sql, args) => { await asOwner(); await db.query("set local session_replication_role = replica"); const r = await val(sql, args); await db.query("set local session_replication_role = origin"); return r; };

/** One row on this horse in each of Horse Health's four tables, written by `by` and asked for by `asker`. */
async function health(animal, by, asker) {
  const share = await once(by, "health_share_add", animal, `${by}/care-share/m.csv`, new Date(Date.now() + 86_400_000).toISOString());
  await put("insert into horsegpt.health_asks (animal_id, asker_id, why) values ($1, $2, 'vet') returning id", [animal, asker]);
  await put("insert into horsegpt.health_watches (animal_id, starts_on, ends_on, checks_a_day, created_by) values ($1, current_date, current_date + 14, 2, $2) returning id", [animal, by]);
  const old = (before) => put("insert into horsegpt.care_record_history (record_id, animal_id, area_code, action, before, written_by) values (gen_random_uuid(), $1, 'health', 'removed', $2, $3) returning id", [animal, before, by]);
  await old({ title: "Spring shots" });
  return { share, old };
}

const TABLES = ["care_record_history", "health_shares", "health_asks", "health_watches", "horse_milestones"];
const on = async (id) => { await asOwner(); const out = []; for (const t of TABLES) out.push(Number(await val(`select count(*) from horsegpt.${t} where animal_id = $1`, [id]))); return out; };

await check("two copies put together: Horse Health's four kinds and a milestone go along, and come back", async () => {
  const [me, vet] = [await person(), await person()];
  const kept = await horse(me), copy = await horse(me);
  await health(copy, me, vet);
  await enter(me); await db.query("insert into horsegpt.horse_milestones (animal_id, happened_on, kind, title) values ($1, '2024-05-01', 'Win', 'First win')", [copy]);
  await enter(me); const r = await val("select horsegpt.horse_merge($1, $2) ->> 'id'", [kept, copy]);
  same([await on(kept), await on(copy)], [[1, 1, 1, 1, 1], [0, 0, 0, 0, 0]], "moved");
  await enter(me); await db.query("select horsegpt.horse_unmerge($1)", [r]);
  same([await on(kept), await on(copy)], [[0, 0, 0, 0, 0], [1, 1, 1, 1, 1]], "back");
});

await check("no two kinds of row share a place in the merge list, and each one listed can be moved", async () => {
  await asOwner();
  const src = async (name) => val("select prosrc from pg_proc where proname = $1 and pronamespace = 'horsegpt'::regnamespace", [name]);
  const listed = [...(await src("horse_merge_lines")).matchAll(/select (\d+), '([\w.]+)'/g)].map((m) => [Number(m[1]), m[2]]);
  // Places left empty on purpose: 49 to 56 are the Marketplace's and Accounts' (20261226214000, not on this branch), and 63 and 64 were never given out.
  const empty = [49, 50, 51, 52, 53, 54, 55, 56, 63, 64];
  same(listed.map(([place]) => place), Array.from({ length: listed.length + empty.length }, (_, i) => i).filter((i) => !empty.includes(i)), "places");
  const moves = [...(await src("horse_merge_move")).matchAll(/when '([\w.]+)' then/g)].map((m) => m[1]);
  // A pair kept apart names two horses, so it is listed once for each side and moved by one line.
  const twice = listed.findIndex(([, home]) => home === "barn_keep_apart");
  same(moves.sort(), listed.filter((_, i) => i !== twice).map(([, home]) => home).sort(), "listed and moved");
});

const NAMED = {
  offer_bookings: async (me, b, id) => {
    const offer = await put("insert into horsegpt.booking_offers (owner_id, profile_id, kind, title, minutes, open_times, tz) values ($1, $2, 'lesson', 'Sample lesson', 60, '[]', 'America/Denver') returning id", [b.owner, b.id]);
    return force("insert into horsegpt.offer_bookings (offer_id, booker_id, animal_id, starts_at, ends_at) values ($1, $2, $3, now() + interval '3 days', now() + interval '73 hours') returning id", [offer, me, id]);
  },
  biz_workbooks: async (me, b, id) => {
    const client = await put("insert into horsegpt.biz_clients (profile_id, user_id, name) values ($1, $2, 'Sample client') returning id", [b.id, me]);
    const visit = await once(b.owner, "biz_workbook_save", b.id, { client, kind: "farrier", horse_name: "Sample Dusty Echo", answers: { note: "quiet" } });
    return force("update horsegpt.biz_workbooks set animal_id = $2 where id = $1 returning id", [visit, id]);
  },
  biz_asks: (me, b, id) => once(me, "biz_ask_send", { what: "Trim two horses", city: "Sampleton", state: "UT", pages: [b.id], horses: [id] }),
  horse_shares: (me, b, id) => put("insert into horsegpt.horse_shares (animal_id, user_id, role) values ($1, $2, 'vet') returning animal_id", [id, b.owner]),
};
for (const [table, name] of Object.entries(NAMED)) {
  await check(`a copy named in ${table} stays as it is, with its health rows on it`, async () => {
    const [me, b] = [await person(), await business()];
    const kept = await horse(me), copy = await horse(me);
    await health(copy, me, b.owner);
    if (!await name(me, b, copy)) throw new Error("the row that names the horse wasn't made");
    await enter(me); await mustFail(MERGE, [kept, copy], new RegExp(`HG_BUSY: ${table}`));
    same((await on(copy)).slice(0, 4), [1, 1, 1, 1], "health rows");
  });
}

const KEYS = ["health_record_changes", "health_links", "health_asks", "health_watches"];
await check("download my data: the owner and the asker get their health rows, a stranger gets none, and no key to a link is in it", async () => {
  const [me, vet, stranger] = [await person(), await person(), await person()];
  const id = await horse(me);
  const { share } = await health(id, me, vet);
  await put("insert into horsegpt.health_share_views (share_id, what) values ($1, 'opened') returning share_id", [share.id ?? share]);
  const x = await mine(me);
  same(KEYS.map((k) => x[k].length), [1, 1, 1, 1], "the owner's");
  same([x.health_record_changes[0].before.title, x.health_links[0].opened.length, x.horses.length], ["Spring shots", 1, 1], "what is in them");
  if (/care-share/.test(JSON.stringify(x.health_links))) throw new Error("the way to a link's file is in the download");
  const asked = await mine(vet), none = await mine(stranger);
  same(KEYS.map((k) => asked[k].length), [0, 0, 1, 0], "the one who asked");
  same(KEYS.map((k) => none[k].length), [0, 0, 0, 0], "a stranger's");
});

await check("download my data: a change to a record its writer keeps to themselves isn't in the horse owner's", async () => {
  const [me, helper] = [await person(), await person()];
  const id = await horse(me);
  const add = (before) => put("insert into horsegpt.care_record_history (record_id, animal_id, area_code, action, before, written_by) values (gen_random_uuid(), $1, 'health', 'changed', $2, $3) returning id", [id, before, helper]);
  await add({ title: "For everyone on the horse" }); await add({ title: "Only mine", only_me: true });
  same((await mine(me)).health_record_changes.map((c) => c.before.title), ["For everyone on the horse"], "the owner's");
  same((await mine(helper)).health_record_changes.length, 2, "the writer's");
});

await check("download my data: messages, health and what was there before stand side by side, and a deleted message is in none of it", async () => {
  const [me, other] = [await person(), await person()];
  await follow(other, me); await follow(me, other);
  const chat = await once(me, "dm_open", other);
  await send(me, chat, "The gate is open");
  const gone = await send(me, chat, "Taken back");
  await run(me, "msg_delete", gone);
  await health(await horse(me), me, other);
  const x = await mine(me);
  same([x.messages_sent.map((m) => m.body), x.health_watches.length, x.horses.length, x.horse_milestones.length, x.chat_choices.length > 0], [["The gate is open"], 1, 1, 0, true], "one download");
  if (/Taken back/.test(JSON.stringify(x))) throw new Error("a deleted message is in the download");
});

const file = async (name) => put("insert into storage.objects (bucket_id, name) values ('photos', $1) returning name", [name]);
const opens = async (uid, name) => { await enter(uid); return Number(await val("select count(*) from storage.objects where bucket_id = 'photos' and name = $1", [name])) === 1; };
await check("photos: a business page's, a review's and a horse's open for another member, and one on nothing opens only for its owner", async () => {
  const [visitor, reviewer, b] = [await person(), await person(), await business()];
  const [onPage, onReview, onHorse, loose] = [await file(`${b.owner}/directory/${randomUUID()}.jpg`), await file(`${reviewer}/directory/${randomUUID()}.jpg`), await file(`${b.owner}/horses/${randomUUID()}.jpg`), await file(`${b.owner}/directory/${randomUUID()}.jpg`)];
  await once(b.owner, "biz_put", b.id, "photo", { path: onPage });
  await once(reviewer, "biz_review_save", b.id, { stars: 4, body: "Sample", photos: [onReview] });
  const id = await horse(b.owner);
  await enter(b.owner); await db.query("update horsegpt.animals set photo_path = $2 where id = $1", [id, onHorse]);
  const got = async (uid) => { const out = []; for (const f of [onPage, onReview, onHorse, loose]) out.push(await opens(uid, f)); return out; };
  same([await got(visitor), await got(b.owner)], [[true, true, true, false], [true, true, true, true]], "who opens which");
});

await finish();
