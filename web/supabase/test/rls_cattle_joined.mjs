// Cattle and Stock joined with Horse Health, Messages and Directory (migration 20261226230900): the horse merge, and the shared barn team and block tables.
// Usage: DATABASE_URL=postgres://... node supabase/test/rls_cattle_joined.mjs
import { asOwner, check, db, finish } from "./harness/rls-harness.mjs";
import { member } from "./harness/screen_gaps-helpers.mjs";
import { hand, must, one, ranch, ref, rows, signIn } from "./harness/stock-helpers.mjs";

const horse = async (owner) => (await one(`insert into horsegpt.animals (owner_id, name) values ($1, 'Sample Dusty Echo') returning id`, [owner])).id;
const line = async (by, barnId, title) => one(`insert into horsegpt.calendar_events (created_by, barn_id, area_code, kind, title, starts_at, all_day, tz) values ($1, $2, 'barn', 'other', $3, now() + interval '3 days', true, 'America/Chicago') returning id`, [by, barnId, title]);
/** Every calendar line but the ones made from stock care, as one string. */
const calendar = async () => { await asOwner(); return JSON.stringify(await rows(`select to_jsonb(e) e from horsegpt.calendar_events e where e.source_table is distinct from 'stock_care' order by e.id`)); };

await check("one merge moves a horse's health watch, brand and inspection together, and taking it apart brings all three back", async () => {
  await asOwner(); const me = await member(); const [kept, copy] = [await horse(me), await horse(me)];
  const at = async (id) => { await asOwner(); return (await rows(`select home from horsegpt.horse_merge_lines($1) order by home`, [id])).map((r) => r.home).filter((h) => ["health_watches", "brandbook_marks", "brand_inspection_animals"].includes(h)).join(); };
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

await finish();
