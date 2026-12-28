// Cattle and Stock joined with Horse Health, Messages and Directory (migration 20261226230900): the horse merge, the shared barn team and block tables, and a barn or its owner going while a brand is kept there.
// Usage: DATABASE_URL=postgres://... node supabase/test/rls_cattle_joined.mjs
import { asOwner, check, db, finish, mustFail } from "./harness/rls-harness.mjs";
import { member } from "./harness/screen_gaps-helpers.mjs";
import { count, hand, must, one, ranch, ref, rows, signIn } from "./harness/stock-helpers.mjs";

const horse = async (owner) => (await one(`insert into horsegpt.animals (owner_id, name) values ($1, 'Sample Dusty Echo') returning id`, [owner])).id;
const line = async (by, barnId, title) => one(`insert into horsegpt.calendar_events (created_by, barn_id, area_code, kind, title, starts_at, all_day, tz) values ($1, $2, 'barn', 'other', $3, now() + interval '3 days', true, 'America/Chicago') returning id`, [by, barnId, title]);
/** Every calendar line but the ones made from stock care, as one string. */
const calendar = async () => { await asOwner(); return JSON.stringify(await rows(`select to_jsonb(e) e from horsegpt.calendar_events e where e.source_table is distinct from 'stock_care' order by e.id`)); };

await check("one merge moves a horse's health watch, brand and inspection together, and taking it apart brings all three back", async () => {
  await asOwner(); const me = await member(); const [kept, copy] = [await horse(me), await horse(me)];
  const at = async (id) => { await asOwner(); return (await rows(`select home from horsegpt.horse_merge_lines($1)`, [id])).map((r) => r.home).filter((h) => ["health_watches", "brandbook_marks", "brand_inspection_animals"].includes(h)).sort().join(); };
  await db.query(`insert into horsegpt.health_watches (animal_id, created_by, reason, starts_on, ends_on, checks_a_day) values ($1, $2, 'Sample fever', current_date, current_date + 3, 2)`, [copy, me]);
  await signIn(me); const mark = (await one(`select horsegpt.brand_save(null, $1) id`, [{ brand_label: "Bar S", animal_id: copy }])).id;
  await db.query(`select horsegpt.brand_inspection_save(null, $1, '{}', $2)`, [{ inspected_on: "2026-12-01", brand_id: mark }, [copy]]);
  const all = "brand_inspection_animals,brandbook_marks,health_watches"; must((await at(copy)) === all, await at(copy));
  await signIn(me); const { r } = await one(`select horsegpt.horse_merge($1, $2) r`, [kept, copy]);
  must((await at(kept)) === all && (await at(copy)) === "", `${await at(kept)} / ${await at(copy)}`);
  await signIn(me); await db.query(`select horsegpt.horse_unmerge($1)`, [r.id]);
  must((await at(copy)) === all && (await at(kept)) === "", "all three came back");
});

await check("someone joining, changing, leaving or being blocked at a barn changes no calendar line that isn't stock care", async () => {
  const r = await ranch(); const boards = await hand(r.at, { edit: true }); const nobody = await hand(r.at);
  await asOwner(); await line(r.owner, r.at, "Farrier for all"); await line(boards, r.at, "Hay comes"); await line(boards, null, "My own lesson"); await line(nobody, r.at, "Clean troughs");
  await signIn(r.owner); await db.query(`select horsegpt.stock_care_add($1, null, jsonb_build_object('kind', 'Vaccine', 'given_on', current_date::text, 'next_due_on', (current_date + 9)::text), $2)`, [[r.a], ref()]);
  const [before, stock] = [await calendar(), await rows(`select id, barn_id, title from horsegpt.calendar_events where source_table = 'stock_care'`)];
  must(stock.length === 1 && JSON.parse(before).length >= 4, "the lines are there");
  const joins = await hand(r.at); await asOwner();
  for (const who of [boards, nobody, joins]) {
    await db.query(`update horsegpt.barn_members set can_see_health = not can_see_health where user_id = $1`, [who]);
    await db.query(`insert into horsegpt.blocks (blocker, blocked) values ($1, $2)`, [r.owner, who]);
    await db.query(`update horsegpt.barn_members set removed_at = now() where user_id = $1`, [who]);
  }
  must((await calendar()) === before, "somebody's line changed");
  const after = await rows(`select id, barn_id, title from horsegpt.calendar_events where source_table = 'stock_care'`);
  must(JSON.stringify(after) === JSON.stringify(stock), "the owner's stock reminder changed though their own stock stayed");
  must((await one(`select count(*)::int n from horsegpt.blocks where blocker = $1`, [r.owner])).n === 3, "a block did not save");
});

/** When a page goes, the database empties the tables that point at it in the order of names it gave their keys. This makes both keys again, the named table's last. */
async function goesLast(last) {
  const first = last === "calendar_events" ? "brandbook_marks" : "calendar_events"; const action = { calendar_events: "cascade", brandbook_marks: "set null" };
  const place = async (t) => (await one(`select min(t.tgname) at from pg_trigger t join pg_constraint c on c.oid = t.tgconstraint where c.conname = $1 and t.tgrelid = 'horsegpt.profiles'::regclass`, [`${t}_barn_id_fkey`])).at;
  await asOwner();
  for (let i = 0; i < 3; i++) { // again if the numbers in the names just got a digit longer (99999, 100000)
    for (const t of [first, last]) await db.query(`alter table horsegpt.${t} drop constraint ${t}_barn_id_fkey, add constraint ${t}_barn_id_fkey foreign key (barn_id) references horsegpt.profiles (id) on delete ${action[t]}`);
    if ((await place(last)) > (await place(first))) return;
  }
  throw new Error(`${last} does not come last`);
}
const brandAt = async (id) => one(`select b.barn_id, b.calendar_event_id, b.brand_label from horsegpt.brandbook_marks b where b.id = $1`, [id]);

// The records are saved before the page goes, as they would be in real life, so each of these cleans up after itself.
for (const last of ["brandbook_marks", "calendar_events"]) for (const by of ["owner", "helper"]) for (const goes of ["page", "account"]) {
  await check(`the barn owner's ${goes} can go while the ${by}'s brand there has a renewal day ahead (${last} emptied last)`, async () => {
    const r = await ranch(); const who = by === "owner" ? r.owner : await hand(r.at, { edit: true });
    await signIn(who); const brand = (await one(`select horsegpt.brand_save(null, $1) id`, [{ brand_label: "Bar S" }])).id;
    await db.query(`select horsegpt.brand_save($1, $2)`, [brand, { brand_label: "Bar S", barn_id: r.at, renews_on: "2090-01-01" }]);
    await asOwner(); const was = await brandAt(brand); const line1 = was.calendar_event_id;
    await db.query("commit");
    try {
      await db.query("begin"); await goesLast(last);
      must(was.barn_id === r.at && (await count(`calendar_events where id = $1 and barn_id = $2`, [line1, r.at])) === 1, "the brand and its reminder start out at the barn");
      await (goes === "page" ? db.query(`delete from horsegpt.profiles where id = $1`, [r.at]) : db.query(`delete from auth.users where id = $1`, [r.owner]));
      must((await count(`profiles where id = $1`, [r.at])) === 0, "the page is gone");
      const now = await brandAt(brand); must(now && now.brand_label === "Bar S" && now.barn_id === null && now.calendar_event_id === null, `the brand stays, with no barn and no reminder: ${JSON.stringify(now)}`);
    } finally {
      await db.query("rollback");
      await db.query(`delete from horsegpt.brandbook_marks where id = $1`, [brand]);
      await db.query(`delete from horsegpt.profiles where id = $1`, [r.at]);
      await db.query(`delete from auth.users where id = any($1)`, [[r.owner, who]]);
      await db.query("begin");
    }
  });
}

await check("a brand is still never tied to a calendar line that isn't its own, on a new brand or a saved one", async () => {
  const r = await ranch(); const mine = async (label) => (await one(`select horsegpt.brand_save(null, $1) id`, [{ brand_label: label, renews_on: "2090-01-01" }])).id;
  const [one1, two] = [await mine("Bar S"), await mine("Bar T")]; await asOwner(); const theirs = (await brandAt(two)).calendar_event_id; const other = (await line(r.owner, r.at, "Farrier for all")).id;
  for (const id of [theirs, other]) {
    await mustFail(`update horsegpt.brandbook_marks set calendar_event_id = $2 where id = $1`, [one1, id], /HG_NOT_FOUND/);
    await mustFail(`insert into horsegpt.brandbook_marks (owner_id, brand_label, calendar_event_id) values ($1, 'Bar U', $2)`, [r.owner, id], /HG_NOT_FOUND/);
  }
});

await check("care somebody else logged is taken back only by its writer or someone who may change the stock", async () => {
  const r = await ranch(); const [writer, plain, boards] = [await hand(r.at), await hand(r.at), await hand(r.at, { edit: true })]; const stranger = await member();
  const care = async (who) => { await signIn(who); const batch = ref(); await db.query(`select horsegpt.stock_care_add($1, null, jsonb_build_object('kind', 'Vaccine', 'given_on', current_date::text), $2)`, [[r.a], batch]); return batch; };
  const left = async (batch) => { await asOwner(); return count(`stock_care where batch_id = $1`, [batch]); };
  const back = async (who, batch) => { await signIn(who); return (await one(`select horsegpt.stock_undo($1) n`, [batch])).n; };
  const batch = await care(writer); must((await left(batch)) === 1, "saved");
  for (const who of [plain, stranger]) must((await back(who, batch)) === 0 && (await left(batch)) === 1, "not theirs to take back");
  must((await back(writer, batch)) === 1 && (await left(batch)) === 0, "the writer's own");
  const again = await care(writer); must((await back(boards, again)) === 1 && (await left(again)) === 0, "a hand who may change the stock");
});

await finish();
