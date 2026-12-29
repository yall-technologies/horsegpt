// Taking Horse Health back out (the undo files from 20261226160000 on) opens nothing an owner keeps to themselves, and putting it in again gives it back.
// Usage: DATABASE_URL=postgres://... node supabase/test/rls_health_undo_private.mjs
import { randomUUID } from "node:crypto";
import { readdirSync, readFileSync } from "node:fs";
import { check, db, finish } from "./harness/rls-harness.mjs";
import { asOwner, cnt, eq, member, ok, one, rows, world } from "./harness/barn_care-helpers.mjs";
import { add, audience, enter, sees } from "./harness/horse-health-helpers.mjs";

const FIRST = "20261226160000", at = (dir) => new URL(`../${dir}/`, import.meta.url);
const files = readdirSync(at("migrations")).filter((f) => f.endsWith(".sql") && f.slice(0, 14) >= FIRST).sort();
const run = async (dir, name) => {
  await asOwner();
  await db.query("select set_config('request.jwt.claims', '', true)"); // The go-live job has no member signed in.
  await db.query("set constraints all immediate");
  await db.query(readFileSync(new URL(name, at(dir)), "utf8").replace(/^\s*(begin|commit);\s*$/gim, "")).catch((e) => { throw new Error(`${name}: ${e.message}`); });
};
const undo = async () => { for (const f of files.toReversed()) await run("undo", `UNDO_${f}`); };
const redo = async () => { for (const f of files) await run("migrations", f); };

const ASIDE = "horsegpt_lockbox.health_aside";
const count = async (who, table, animal) => { await enter(who); return cnt(`select count(*) n from horsegpt.${table} where animal_id = $1`, [animal]); };
const all = async (who, animal) => [await count(who, "care_records", animal), await count(who, "medication_plans", animal), await count(who, "feed_plans", animal)];
// Lines waiting in the locked table: records alone, unless asked for every kind. Null when there is no table.
const aside = async (every = false) => { await asOwner(); return (await one("select to_regclass($1) is not null t", [ASIDE])).t ? cnt(`select count(*) n from ${ASIDE} where $1 or home = 'care_records'`, [every]) : null; };
const keep = async (who, id) => { await enter(who); await db.query("select horsegpt.care_record_fix($1, '{\"only_me\": true}')", [id]); };
const raw = async (table, id) => { await asOwner(); return (await one(`select to_jsonb(x) j from horsegpt.${table} x where id = $1`, [id]))?.j; };
const file = async (who, animal, name, visibility = "private") => {
  await asOwner();
  return one(`insert into horsegpt.uploads (owner_id, file_path, mime_type, size_bytes, file_sha256, animal_id, visibility, status, title) values ($1, $2::text, 'image/jpeg', 10, encode(sha256(convert_to($2::text, 'UTF8')), 'hex'), $3, $4, 'saved', $5) returning id, file_path`,
    [who.id, `${who.id}/${randomUUID()}.jpg`, animal, visibility, name]);
};
const plans = async (w) => {
  await enter(w.O);
  await db.query("select horsegpt.medication_plan_create($1, 'Sample paste', now(), 3)", [w.dash]);
  const feed = (await one("insert into horsegpt.feed_plans (animal_id, feeding_time) values ($1, 'morning') returning id", [w.dash])).id;
  const item = (await one("insert into horsegpt.feed_items (plan_id, kind, product) values ($1, 'hay', 'Sample hay') returning id", [feed])).id;
  await db.query("insert into horsegpt.feed_ticks (plan_id, on_date) values ($1, current_date)", [feed]);
  return { feed, item };
};

await check("undo: a record marked only me stays shut to the vet and the barn", async () => {
  const w = await world();
  await enter(w.O);
  const [a, b] = [await add(w.dash, "injury", "health"), await add(w.dash, "coggins", "travel")];
  await keep(w.O, a.record_id);
  await undo();
  for (const who of [w.V, w.S, w.M]) { await enter(who); eq([await sees(a.record_id), await sees(b.record_id)], [0, 1], "only the open one"); }
});

await check("undo: records, medicine plans and feed plans in a group the owner keeps stay shut too", async () => {
  const w = await world();
  await enter(w.O);
  await add(w.dash, "injury", "health"); await add(w.dash, "coggins", "travel"); await plans(w);
  for (const g of ["medical", "papers", "regimens", "feed"]) await audience(w, g, "owner");
  eq(await all(w.V, w.dash), [0, 0, 0], "before");
  await undo();
  for (const who of [w.V, w.S, w.M]) eq(await all(who, w.dash), [0, 0, 0], "after the undo");
});
await check("redo: every hidden line comes back as it was, with the owner's choices, its links and its older words", async () => {
  const w = await world();
  await enter(w.O);
  const own = await add(w.dash, "injury", "health", { due: "2027-02-01" });
  await enter(w.V); const vet = await add(w.dash, "vet_visit", "health");
  await enter(w.O); await db.query("select horsegpt.care_record_fix($1, '{\"title\": \"second\"}')", [own.record_id]);
  await keep(w.O, own.record_id);
  const cost = (await one("insert into horsegpt.expenses (animal_id, amount_cents, kind, care_record_id) values ($1, 100, 'vet', $2) returning id", [w.dash, own.record_id])).id;
  const p = await plans(w);
  await audience(w, "regimens", "owner"); await audience(w, "feed", "owner"); await audience(w, "medical", "owner"); await audience(w, "papers", "members");
  const state = async () => {
    await asOwner();
    const list = async (t, by = "animal_id", id = w.dash) => (await rows(`select to_jsonb(x) j from horsegpt.${t} x where ${by} = $1 order by to_jsonb(x)::text`, [id])).map((r) => { delete r.j.updated_at; return r.j; });
    return [await list("care_records"), await list("medication_plans"), await list("feed_plans"), await list("feed_items", "plan_id", p.feed), await list("feed_ticks", "plan_id", p.feed),
      await list("care_record_history"), await list("horse_field_settings"), (await raw("expenses", cost)).care_record_id];
  };
  const before = await state();
  ok(before[0].length === 2 && before[5].length >= 2 && before[6].length === 4 && before[7] === own.record_id, "something to lose");
  await undo();
  for (const who of [w.V, w.S, w.O]) eq(await all(who, w.dash), [0, 0, 0], "nobody sees them meanwhile");
  eq((await raw("expenses", cost)).care_record_id, null, "the cost stays, without its record");
  await redo();
  eq(await state(), before, "the same as before");
  eq(await aside(true), 0, "nothing left behind");
  await enter(w.V); eq([await sees(own.record_id), await sees(vet.record_id)], [0, 1], "the vet sees what the vet wrote");
  await enter(w.O); eq([await sees(own.record_id), await sees(vet.record_id)], [1, 1], "the owner sees both");
  eq((await all(w.S, w.dash)), [0, 0, 0], "still shut to the barn");
  await enter(w.O); await db.query("select horsegpt.care_record_remove($1, 'mistake')", [own.record_id]);
});

await check("an undo with nothing hidden leaves nothing behind, and one with something hidden leaves a table nobody can read", async () => {
  const w = await world();
  await enter(w.O); const r = await add(w.dash, "injury", "health");
  await undo();
  eq(await aside(), null, "no table");
  eq(await cnt("select count(*) n from pg_proc where proname = 'health_set_aside'"), 0, "no function");
  await enter(w.V); eq(await sees(r.record_id), 1, "an open record stays open");
  await redo(); await keep(w.O, r.record_id); await undo();
  eq(await aside(), 1, "one line");
  for (const role of ["anon", "authenticated", "service_role"]) for (const what of ["select", "insert", "update", "delete"]) eq((await one("select has_table_privilege($1, $2, $3) p", [role, ASIDE, what])).p, false, `${role} ${what}`);
  eq(await one("select relrowsecurity a, relforcerowsecurity b from pg_class where oid = $1::regclass", [ASIDE]), { a: true, b: true }, "row rules on");
  await redo(); await undo(); eq(await aside(), 1, "a second round works the same");
});

await check("a record kept after the first undo file ran is caught by the later ones", async () => {
  const w = await world();
  await enter(w.O); const [a, b] = [await add(w.dash, "injury", "health"), await add(w.dash, "coggins", "travel")];
  await audience(w, "papers", "owner");
  let late;
  for (const f of files.toReversed()) {
    await run("undo", `UNDO_${f}`);
    if (f.startsWith("20261226160300")) { await asOwner(); await db.query("update horsegpt.care_records set only_me = true where id = $1", [a.record_id]); }
    if (f.startsWith("20261226160100")) { await enter(w.O); late = await add(w.dash, "coggins", "travel"); }
  }
  await enter(w.V); eq([await sees(a.record_id), await sees(b.record_id), await sees(late.record_id)], [0, 0, 0], "all shut");
  await redo();
  await enter(w.O); eq([await sees(a.record_id), await sees(b.record_id), await sees(late.record_id)], [1, 1, 1], "all back");
  await enter(w.V); eq([await sees(a.record_id), await sees(b.record_id), await sees(late.record_id)], [0, 0, 0], "and still shut");
});

await check("Admin's own choice for a group holds through undo and redo", async () => {
  const w = await world();
  await enter(w.O); const r = await add(w.dash, "injury", "health");
  await asOwner(); await db.query("update horsegpt.visibility_defaults set default_audience = 'owner' where key = 'medical'");
  await undo(); await enter(w.V); eq(await sees(r.record_id), 0, "undone");
  await redo(); await enter(w.V); eq(await sees(r.record_id), 0, "again");
  await enter(w.O); eq(await sees(r.record_id), 1, "the owner");
});

await check("files of hidden records stay out of an ad, while undone and afterwards, also when the record was taken off", async () => {
  const w = await world(); await asOwner(); const buyer = await member();
  const [a, b, c] = [await file(w.O, w.dash, "Kept photo"), await file(w.O, w.dash, "Taken off photo"), await file(w.O, w.dash, "Open photo")];
  await enter(w.O);
  const [one1, two, three] = [await add(w.dash, "injury", "health"), await add(w.dash, "injury", "health"), await add(w.dash, "injury", "health")];
  await asOwner();
  for (const [r, f] of [[one1, a], [two, b], [three, c]]) await db.query("update horsegpt.care_records set file_paths = array[$2] where id = $1", [r.record_id, f.file_path]);
  await keep(w.O, one1.record_id); await keep(w.O, two.record_id);
  await enter(w.O); await db.query("select horsegpt.care_record_remove($1, 'mistake')", [two.record_id]);
  await asOwner(); await db.query("set local session_replication_role = replica");
  const ad = (await one("insert into horsegpt.listings (seller_id, kind, title, animal_id, share_records, status, expires_at) values ($1, 'horse_sale', 'Sample ad', $2, true, 'active', now() + interval '9 days') returning id", [w.O.id, w.dash])).id;
  await db.query("set local session_replication_role = origin");
  const shown = async () => { await enter(buyer); return (await rows("select section, title from horsegpt.listing_shared_records($1) order by 1, 2", [ad])).map((r) => r.title); };
  const want = ["Open photo", "injury"];
  eq(await shown(), want, "before");
  await undo(); eq(await shown(), want, "undone");
  await enter(w.O); eq(await cnt("select count(*) n from horsegpt.uploads where id = any($1)", [[a.id, b.id, c.id]]), 3, "the owner still has every file");
  await redo(); eq(await shown(), want, "again");
  eq([(await raw("uploads", a.id)).animal_id, (await raw("uploads", b.id)).animal_id], [w.dash, w.dash], "the files are back on the horse");
  await asOwner(); eq(await rows(`select home, line ->> 'file_path' f, line -> 'before' -> 'file_paths' b from ${ASIDE}`), [], "nothing left behind");
});

await check("a horse that got a new owner meanwhile doesn't hand over what the old one hid", async () => {
  const w = await world();
  await enter(w.O); const r = await add(w.dash, "injury", "health"); await keep(w.O, r.record_id);
  await undo();
  await asOwner(); await db.query("set local session_replication_role = replica"); await db.query("update horsegpt.animals set owner_id = $2 where id = $1", [w.dash, w.X.id]); await db.query("set local session_replication_role = origin");
  await redo();
  for (const who of [w.X, w.V, w.S]) { await enter(who); eq(await sees(r.record_id), 0, "shut"); }
  eq(await aside(), 1, "kept in the locked table");
});

await check("two copies put together meanwhile: hidden lines never open, and come apart again", async () => {
  const w = await world();
  await enter(w.O);
  const copy = (await one("insert into horsegpt.animals (name, farm_id, visibility, sex) values ('SAMPLE BRISK ARROW', $1, 'private', 'gelding') returning id", [w.barn])).id;
  const c = { ...w, dash: copy };
  const [a, b] = [await add(copy, "injury", "health"), await add(copy, "coggins", "travel")];
  await keep(w.O, a.record_id); await plans(c);
  for (const g of ["papers", "regimens", "feed"]) await audience(c, g, "owner");
  await undo();
  await enter(w.O); const merge = (await one("select horsegpt.horse_merge($1, $2) m", [w.dash, copy])).m;
  await redo();
  for (const id of [a.record_id, b.record_id]) eq([(await raw("care_records", id)).animal_id, (await raw("care_records", id)).only_me], [w.dash, true], "with the kept horse, only me");
  for (const who of [w.S, w.M, w.V]) { eq(await all(who, w.dash), [0, 0, 0], "kept horse"); eq(await all(who, copy), [0, 0, 0], "the copy"); }
  eq(await all(w.O, w.dash), [2, 0, 0], "the owner's records"); eq(await all(w.O, copy), [0, 1, 1], "the plans stay on the copy");
  await enter(w.O); await db.query("select horsegpt.horse_unmerge($1)", [merge.id]);
  eq(await all(w.O, copy), [2, 1, 1], "apart again"); eq(await all(w.S, copy), [0, 0, 0], "still shut");
});

await check("something newer in its place wins, and a closed account takes its hidden lines along", async () => {
  const w = await world(); const p = await plans(w);
  await audience(w, "feed", "owner");
  await undo();
  await enter(w.O); const newer = (await one("insert into horsegpt.feed_plans (animal_id, feeding_time, notes) values ($1, 'morning', 'newer') returning id", [w.dash])).id;
  await redo();
  ok(await raw("feed_plans", newer), "the newer plan stands"); eq(await raw("feed_plans", p.feed), undefined, "the older one waits"); eq(await aside(true), 1, "in the locked table");
  eq(await count(w.S, "feed_plans", w.dash), 0, "both shut to the barn");
  await asOwner(); await db.query("delete from horsegpt.animals where id = $1", [w.dash]); eq(await aside(true), 0, "gone with the horse");
});

await check("dates and reminders on the calendar stay as they were, for the same people", async () => {
  const w = await world();
  await enter(w.O); const r = await add(w.dash, "injury", "health", { due: "2027-02-01" }); await keep(w.O, r.record_id); await plans(w); await audience(w, "regimens", "owner");
  const dates = async () => { const out = []; for (const who of [w.O, w.V, w.S, w.N, w.X]) out.push(await count(who, "calendar_events", w.dash)); return out; };
  const before = await dates(); await undo(); eq(await dates(), before, "undone"); await redo(); eq(await dates(), before, "again");
  ok((await raw("care_records", r.record_id)).calendar_event_id, "the record has its date again");
});

await check("undo and redo: health access that was given for a number of days keeps its end", async () => {
  const w = await world();
  await enter(w.O); const r = await add(w.dash, "injury", "health");
  await asOwner();
  for (const [who, days] of [[w.X, -1], [w.N, 20], [w.C, 20]]) await db.query("insert into horsegpt.horse_shares (animal_id, user_id, role, can_see_health, granted_by, health_until) values ($1, $2, 'trainer', true, $3, now() + make_interval(days => $4))", [w.dash, who.id, w.O.id, days]);
  const shares = async () => { await asOwner(); return (await rows("select to_jsonb(s) j from horsegpt.horse_shares s where animal_id = $1 order by user_id", [w.dash])).map((x) => x.j); };
  const seen = async () => { const out = []; for (const who of [w.X, w.N, w.V]) { await enter(who); out.push(await sees(r.record_id)); } return out; };
  const before = await shares();
  eq(await seen(), [0, 1, 1], "before");
  await undo(); eq(await seen(), [0, 0, 1], "undone: only the share with no end");
  await redo(); eq(await seen(), [0, 1, 1], "again"); eq(await shares(), before, "the same dates"); eq(await aside(true), 0, "nothing left behind");
  await undo(); await enter(w.O); await db.query("update horsegpt.horse_shares set revoked_at = now() where animal_id = $1 and user_id = $2", [w.dash, w.N.id]);
  await redo(); eq(await seen(), [0, 0, 1], "one the owner ended meanwhile stays ended");
  await asOwner(); eq((await one("select can_see_health h from horsegpt.horse_shares where animal_id = $1 and user_id = $2", [w.dash, w.N.id])).h, false, "and shut");
});

await check("undo: a file saved under its older name stays out of an ad too", async () => {
  const w = await world(); await asOwner(); const buyer = await member();
  const f = await file(w.O, w.dash, "Scanned paper");
  await enter(w.O); const r = await add(w.dash, "coggins", "travel", { details: { file_path: f.file_path } }); await keep(w.O, r.record_id);
  await asOwner(); await db.query("set local session_replication_role = replica");
  const ad = (await one("insert into horsegpt.listings (seller_id, kind, title, animal_id, share_records, status, expires_at) values ($1, 'horse_sale', 'Sample ad', $2, true, 'active', now() + interval '9 days') returning id", [w.O.id, w.dash])).id;
  await db.query("set local session_replication_role = origin");
  const shown = async () => { await enter(buyer); return cnt("select count(*) n from horsegpt.listing_shared_records($1)", [ad]); };
  eq(await shown(), 0, "before"); await undo(); eq(await shown(), 0, "undone"); await redo(); eq(await shown(), 0, "again");
  eq((await raw("uploads", f.id)).animal_id, w.dash, "back on the horse");
});

await finish();
