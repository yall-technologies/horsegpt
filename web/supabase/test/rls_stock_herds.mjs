// Cattle and stock: who sees and changes animals, herds, words and imports (migrations 20261226070000 and 070100).
// Usage: DATABASE_URL=postgres://... node supabase/test/rls_stock_herds.mjs
import { asOwner, check, db, finish, mustFail } from "./harness/rls-harness.mjs";
import { barn, member } from "./harness/screen_gaps-helpers.mjs";
import { count, flag, hand, herd, must, one, ranch, ref, rows, save, setting, signIn } from "./harness/stock-helpers.mjs";

await check("the barn's team sees the barn's stock only, a stranger and somebody taken off the team see none", async () => {
  const r = await ranch(); const team = await hand(r.at); const stranger = await member();
  await signIn(team);
  must((await count("stock_animals")) === 2, "two at the barn, not the private one");
  await signIn(stranger);
  must((await count("stock_animals")) === 0, "none");
  await asOwner();
  await db.query(`update horsegpt.barn_members set removed_at = now() where user_id = $1`, [team]);
  await signIn(team);
  must((await count("stock_animals")) === 0, "none once removed");
});
await check("the team switch off hides the stock from the team and leaves the owner's alone", async () => {
  const r = await ranch(); const team = await hand(r.at, { edit: true });
  await flag("stock_team", false);
  await signIn(team);
  must((await count("stock_animals")) === 0, "hidden");
  await mustFail(`select horsegpt.stock_save($1, $2)`, [r.a, { tag: "X", kind: "cattle" }], /HG_NOT_FOUND/);
  await signIn(r.owner);
  must((await count("stock_animals")) === 3, "the owner's");
});
await check("only somebody with the edit right changes stock, and what they add belongs to the barn's owner", async () => {
  const r = await ranch(); const [looks, edits] = [await hand(r.at), await hand(r.at, { edit: true })]; const stranger = await member();
  for (const m of [looks, stranger]) {
    await signIn(m);
    await mustFail(`select horsegpt.stock_save($1, $2)`, [r.a, { tag: "X", kind: "cattle", barn_id: r.at }], /HG_NOT_FOUND/);
    await mustFail(`select horsegpt.stock_save(null, $1)`, [{ tag: "X", kind: "cattle", barn_id: r.at }], /HG_NOT_YOURS/);
    await mustFail(`select horsegpt.stock_status_set($1, 'sold', null, null, null)`, [[r.a]], /HG_NOT_FOUND/);
  }
  await signIn(edits);
  await save({ tag: "A1", barn_id: r.at }, r.a);
  const added = await save({ tag: "NEW1", barn_id: r.at });
  await mustFail(`select horsegpt.stock_save($1, $2)`, [r.a, { tag: "A1", kind: "cattle" }], /HG_NOT_YOURS/);
  await mustFail(`select horsegpt.stock_save($1, $2)`, [r.own, { tag: "A1", kind: "cattle" }], /HG_NOT_FOUND/);
  must((await db.query(`update horsegpt.stock_animals set tag = 'direct' where id = $1`, [r.a])).rowCount === 0, "no way around the function");
  await asOwner();
  must((await one(`select owner_id from horsegpt.stock_animals where id = $1`, [added])).owner_id === r.owner, "the owner's");
});
await check("nobody can push stock into another barn, or name another member's animal or brand", async () => {
  const r = await ranch(); const other = await member(); const theirs = await barn(other);
  await signIn(other);
  const bull = await save({});
  const mark = (await one(`insert into horsegpt.brandbook_marks (owner_id, brand_label) values ($1, 'Bar S') returning id`, [other])).id;
  await signIn(r.owner);
  await mustFail(`update horsegpt.stock_animals set barn_id = $2 where id = $1`, [r.a, theirs], /HG_NOT_YOURS/);
  await mustFail(`update horsegpt.stock_animals set sire_id = $2 where id = $1`, [r.a, bull], /HG_BAD_PARENT/);
  await mustFail(`update horsegpt.stock_animals set dam_id = $1 where id = $1`, [r.a], /HG_BAD_PARENT/);
  await mustFail(`update horsegpt.stock_animals set brand_id = $2 where id = $1`, [r.a, mark], /HG_NOT_FOUND/);
  await mustFail(`insert into horsegpt.stock_animals (tag, barn_id) values ('X9', $1)`, [theirs], /HG_NOT_YOURS/);
  await mustFail(`select horsegpt.stock_save($1, $2)`, [r.a, { tag: "A1", kind: "cattle", barn_id: r.at, sire_id: bull }], /HG_BAD_PARENT/);
  await db.query(`update horsegpt.stock_animals set sire_id = $2, dam_id = $3 where id = $1`, [r.a, r.b, r.own]);
});
await check("only the owner turns For sale on, and leaving it out keeps it as it was", async () => {
  const r = await ranch(); const base = { tag: "A1", kind: "cattle", barn_id: r.at };
  const isFor = async () => { await asOwner(); return (await one(`select for_sale from horsegpt.stock_animals where id = $1`, [r.a])).for_sale; };
  await signIn(r.owner); await db.query(`select horsegpt.stock_save($1, $2)`, [r.a, { ...base, for_sale: true }]);
  must(await isFor(), "the owner's tick is saved");
  await signIn(r.owner); await db.query(`select horsegpt.stock_save($1, $2)`, [r.a, base]);
  must(await isFor(), "a save without it changes nothing");
  await signIn(r.owner); await db.query(`select horsegpt.stock_save($1, $2)`, [r.a, { ...base, for_sale: false }]);
  must(!(await isFor()), "the owner can take it off");
});
await check("a status set for many keeps its own word, and sold takes For sale off", async () => {
  const r = await ranch();
  await db.query(`update horsegpt.stock_animals set for_sale = true where id = $1`, [r.a]);
  must((await one(`select horsegpt.stock_status_set($1, 'sold', 'Culled', null, 'Bad feet') n`, [[r.a, r.b]])).n === 2, "two");
  const s = await one(`select status, status_label, status_note, for_sale, status_on = current_date as today from horsegpt.stock_animals where id = $1`, [r.a]);
  must(s.status === "sold" && s.status_label === "Culled" && s.status_note === "Bad feet" && !s.for_sale && s.today, JSON.stringify(s));
});
await check("own words are the member's alone, never doubled, and stop at the Admin limit", async () => {
  const [a, b] = [await member(), await member()];
  await setting("stock_own_list_max", 2);
  await signIn(a);
  for (const w of ["Bison", "bison ", "Elk"]) await db.query(`select horsegpt.stock_word_add('kind', $1, null)`, [w]);
  must((await count("stock_words")) === 2, "two, not three");
  await mustFail(`select horsegpt.stock_word_add('kind', 'Yak', null)`, [], /HG_LIST_FULL: 2/);
  const id = (await one(`select id from horsegpt.stock_words limit 1`)).id;
  await signIn(b);
  must((await count("stock_words")) === 0, "not theirs");
  await db.query(`select horsegpt.stock_word_remove($1)`, [id]);
  await signIn(a);
  must((await count("stock_words")) === 2, "still there");
  await db.query(`select horsegpt.stock_word_remove($1)`, [id]);
  must((await count("stock_words")) === 1, "gone");
});
await check("a herd takes only its owner's animals, moves pastures, and the team sees it", async () => {
  const r = await ranch(); const other = await member(); const team = await hand(r.at);
  await signIn(other);
  const theirs = await save({});
  await signIn(r.owner);
  const h = await herd({ barn_id: r.at, place: "North" }, [r.a, r.b, theirs]);
  must((await count("stock_herd_animals")) === 2, "two");
  await signIn(team);
  must((await count("stock_herds")) === 1, "seen");
  await mustFail(`select horsegpt.stock_herd_put($1, $2, false)`, [h, [r.a]], /HG_NOT_FOUND/);
  await db.query(`select horsegpt.stock_herd_move($1, 'Creek', current_date)`, [h]);
  await mustFail(`select horsegpt.stock_herd_move($1, 'creek', current_date)`, [h], /HG_SAME_PLACE/);
  const m = await one(`select from_place, to_place, head, moved_by from horsegpt.stock_moves`);
  must(m.from_place === "North" && m.to_place === "Creek" && m.head === 2 && m.moved_by === team, JSON.stringify(m));
  await signIn(other);
  must((await count("stock_herds")) + (await count("stock_moves")) + (await count("stock_herd_animals")) === 0, "a stranger sees none");
  await mustFail(`select horsegpt.stock_herd_move($1, 'Mine', current_date)`, [h], /HG_NOT_FOUND/);
  await setting("stock_herds_max", 1);
  await signIn(r.owner);
  await mustFail(`select horsegpt.stock_herd_save(null, '{"name":"More"}')`, [], /HG_HERDS_FULL: 1/);
});
await check("an import adds each tag once, skips those already there, and can be taken back", async () => {
  const r = await ranch(); const batch = ref(); const h = await herd({ barn_id: r.at });
  await save({ tag: "101", barn_id: r.at });
  const sheet = JSON.stringify([{ tag: "101" }, { tag: "102", breed: "Corriente", weight_lb: 410 }, { tag: "103", kind: "goat" }, { tag: " 103 " }, { tag: "" }]);
  const load = async () => one(`select * from horsegpt.stock_import($1, $2, $3, $4)`, [sheet, r.at, h, batch]);
  const first = await load();
  must(first.added === 2 && first.skipped === 3, JSON.stringify(first));
  must((await load()).added === 0, "the same import twice adds nothing");
  must((await count("stock_herd_animals")) === 2, "in the herd");
  const looks = await hand(r.at);
  await signIn(looks);
  await mustFail(`select * from horsegpt.stock_import($1, $2, null, $3)`, [sheet, r.at, ref()], /HG_NOT_YOURS/);
  must((await one(`select horsegpt.stock_undo($1) n`, [batch])).n === 0, "not theirs to take back");
  await signIn(r.owner);
  must((await one(`select horsegpt.stock_undo($1) n`, [batch])).n === 2, "taken back");
  await setting("stock_import_max", 2);
  await signIn(r.owner);
  await mustFail(`select * from horsegpt.stock_import($1, null, null, $2)`, [sheet, ref()], /HG_TOO_MANY: 2/);
});
await check("a tally sheet photo counts against the member's own day", async () => {
  const [a, b] = [await member(), await member()]; await setting("stock_sheet_reads_per_day", 1);
  await signIn(a); await db.query(`select horsegpt.stock_sheet_read_take()`);
  await mustFail(`select horsegpt.stock_sheet_read_take()`, [], /HG_RATE_LIMIT: 1 photos/);
  await mustFail(`delete from horsegpt.stock_sheet_reads`, [], /permission denied/);
  await signIn(b); await db.query(`select horsegpt.stock_sheet_read_take()`);
});
await check("nobody signed out reaches any of it", async () => {
  await db.query("set local role anon");
  for (const t of ["stock_herds", "stock_care", "stock_costs", "stock_jobs", "brand_inspections"]) await mustFail(`select 1 from horsegpt.${t}`, [], /permission denied/);
  await mustFail(`select horsegpt.stock_save(null, '{"tag":"1"}')`, [], /permission denied/);
  await asOwner();
  const open = await rows(`select p.proname from pg_proc p where p.pronamespace = 'horsegpt'::regnamespace and (p.proname like 'stock%' or p.proname like 'brand%') and has_function_privilege('anon', p.oid, 'execute')`);
  must(open.length === 0, JSON.stringify(open));
});
await finish();
