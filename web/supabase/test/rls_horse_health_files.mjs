// Horse Health: the files on records, and the day a Coggins ends.
// Usage: DATABASE_URL=postgres://... node supabase/test/rls_horse_health_files.mjs
import { check, db, mustFail, finish } from "./harness/rls-harness.mjs";
import { asOwner, eq, one, rows, world } from "./harness/barn_care-helpers.mjs";
import { add, enter, force, setting } from "./harness/horse-health-helpers.mjs";

await check("a file goes on a record only from somebody who may open it", async () => {
  const w = await world();
  const put = async (name) => {
    const path = `${w.O.id}/horse-files/${name}.jpg`;
    await asOwner(); await db.query("insert into horsegpt.uploads (owner_id, file_path, file_name, mime_type, size_bytes, file_sha256, source, animal_id, visibility, status) values ($1, $2, $3, 'image/jpeg', 10, encode(sha256(convert_to($3, 'UTF8')), 'hex'), 'horse_page', $4, 'team', 'saved')", [w.O.id, path, name, w.dash]);
    return path;
  };
  const opens = async (who, path) => { await enter(who); return (await one("select horsegpt.can_see_record_file($1) y", [path])).y; };
  const add2 = "insert into horsegpt.care_records (animal_id, area_code, kind, occurred_on, title, created_by, file_paths, details) values ($1, 'health', 'injury', '2026-10-02', 'mine', $2, $3, $4) returning id";
  const [kept, loose, open] = [await put("kept"), await put("loose"), await put("open")];
  await enter(w.O); const [a, b] = [await add(w.dash, "injury", "health", { details: { only_me: true } }), await add(w.dash, "injury", "health")];
  for (const [r, f] of [[a, kept], [b, open]]) await db.query("select horsegpt.care_record_fix($1, $2)", [r.record_id, { file_paths: [f] }]);
  await enter(w.V);
  for (const f of [kept, loose]) {
    await mustFail(add2, [w.dash, w.V.id, [f], {}], /HG_NOT_YOURS/);
    for (const key of ["filePath", "file_path"]) await mustFail(add2, [w.dash, w.V.id, [], { [key]: f }], /HG_NOT_YOURS/);
  }
  const mine = (await one(add2, [w.dash, w.V.id, [open, `${w.V.id}/horse-files/own.jpg`], {}])).id;
  await mustFail("update horsegpt.care_records set file_paths = file_paths || $2::text where id = $1", [mine, kept], /HG_NOT_YOURS/);
  await force("update horsegpt.care_records set file_paths = array[$2, $3] where id = $1", [mine, kept, open]);
  eq([await opens(w.V, kept), await opens(w.V, open), await opens(w.O, kept)], [false, true, true], "the kept one stays shut");
  await enter(w.O); await db.query("select horsegpt.care_record_remove($1)", [a.record_id]);
  eq(await opens(w.V, kept), false, "also when its record was taken off");
  // A record taken off and put back by its writer keeps its photos.
  await enter(w.O); await db.query("update horsegpt.care_records set file_paths = array[$2::text] where id = $1", [mine, open]); await db.query("select horsegpt.care_record_fix($1, '{\"file_paths\": []}')", [b.record_id]);
  await enter(w.V); const h = (await one("select horsegpt.care_record_remove($1) h", [mine])).h; await db.query("select horsegpt.care_record_put_back($1)", [h]);
  eq([(await one("select file_paths p from horsegpt.care_records where id = $1", [mine])).p, await opens(w.V, open)], [[open], true], "put back whole");
});

await check("a paper scanned under its older name stays out of an ad when its record is kept", async () => {
  const w = await world(), path = `${w.O.id}/scan.pdf`;
  await asOwner(); await db.query("insert into horsegpt.uploads (owner_id, file_path, file_name, mime_type, size_bytes, file_sha256, animal_id, visibility, status) values ($1, $2, 'scan.pdf', 'application/pdf', 10, repeat('b', 64), $3, 'private', 'saved')", [w.O.id, path, w.dash]);
  await enter(w.O); const r = await add(w.dash, "coggins", "travel", { details: { file_path: path } });
  await force("insert into horsegpt.listings (seller_id, animal_id, kind, title, price_cents, status, share_records) values ($1, $2, 'horse_sale', 'Sample horse', 100, 'active', true)", [w.O.id, w.dash]);
  await enter(w.O); await db.query("update horsegpt.animals set visibility = 'members' where id = $1", [w.dash]);
  const ad = (await one("select id from horsegpt.listings where animal_id = $1", [w.dash])).id;
  const shown = async () => { await enter(w.X); return (await rows("select section from horsegpt.listing_shared_records($1)", [ad])).map((x) => x.section); };
  eq(await shown(), ["file"], "open");
  await enter(w.O); await db.query("select horsegpt.care_record_fix($1, '{\"only_me\": true}')", [r.record_id]); eq(await shown(), [], "kept");
  await enter(w.O); await db.query("select horsegpt.care_record_remove($1)", [r.record_id]); eq(await shown(), [], "taken off");
});

await check("a Coggins ends on its saved date or after Admin's months, whichever comes first", async () => {
  const w = await world();
  await enter(w.O); const r = await add(w.dash, "coggins", "travel", { details: { result: "Negative" } });
  const until = async (tested, saved, months) => {
    await asOwner(); await db.query("update horsegpt.care_records set occurred_on = current_date - $2::int, expires_on = current_date + $3::int where id = $1", [r.record_id, tested, saved]);
    await setting("daysheet_coggins_months", months); await asOwner();
    return (await rows("select until = current_date + $2::int as saved, until = (occurred_on + make_interval(months => $3))::date as months from horsegpt.health_good_coggins($1)", [w.dash, saved, months]))[0] ?? null;
  };
  const standing = async () => (await one("select horsegpt.coggins_standing($1) = $2 y", [w.dash, r.record_id])).y ?? false;
  eq([await until(1200, 3650, 12), await standing()], [null, false], "tested years ago with a far date: not at check-in either");
  eq(await until(100, 3650, 12), { saved: false, months: true }, "a far date is cut to twelve months"); eq(await standing(), true, "check-in counts it");
  eq(await until(100, 30, 12), { saved: true, months: false }, "a sooner date stands");
  eq(await until(400, 3650, 24), { saved: false, months: true }, "Admin's 24 months");
});

await finish();
