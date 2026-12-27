// Shared seeding for the producer office database tests (rls_producer_*.mjs). Everyone and everything here is made up.
import { asOwner, db } from "./rls-harness.mjs";
import { member } from "./screen_gaps-helpers.mjs";
import { one, rows, show, signIn } from "./events-helpers.mjs";

/** A show with its class set up as given, signed in as its owner. */
export async function office(cls = {}) {
  const s = await show();
  await setClass(s.cls, cls);
  await signIn(s.owner);
  return s;
}
/** Runs one line as a fact of the test, not as a change someone made, so no guard has to pass. */
export async function fact(sql, params) {
  await asOwner();
  await db.query("set session_replication_role = replica");
  await db.query(sql, params);
  await db.query("set session_replication_role = origin");
}
/** Entry columns set straight in the table: who entered, the rider's own page, a number already given. */
export async function setEntry(id, cols) {
  for (const [k, v] of Object.entries(cols)) await fact(`update horsegpt.entries set ${k} = $2 where id = $1`, [id, v]);
}
/** Class columns set straight in the table, so a test can start from any class. */
export async function setClass(id, cols) {
  await asOwner();
  for (const [k, v] of Object.entries(cols)) await db.query(`update horsegpt.classes set ${k} = $2 where id = $1`, [id, v]);
}
/** Entries typed in by the office: [rider, horse, more columns]. Gives back their ids in the same order. */
export async function enterAll(s, cls, list) {
  await signIn(s.owner);
  const ids = [];
  for (const [rider, horse, more = {}] of list) {
    const { id } = await one(`insert into horsegpt.entries (event_id, class_id, rider_name, horse_name) values ($1, $2, $3, $4) returning id`, [s.event, cls, rider, horse]);
    ids.push(id);
    if (Object.keys(more).length) await setEntry(id, more);
    await signIn(s.owner);
  }
  return ids;
}
/** Many riders, one horse each: Sample Rider 1 on Sample Horse 1, and so on. */
export const crowd = (n) => Array.from({ length: n }, (_, i) => [`Sample Rider ${i + 1}`, `Sample Horse ${i + 1}`]);
/** Saves runs: a number is a time, a word is a no-time code. */
export async function runAll(ids, marks) {
  for (const [i, id] of ids.entries()) {
    const m = marks[i];
    if (m == null) continue;
    await db.query(`select horsegpt.office_save_run($1, $2, null, $3)`, [id, typeof m === "number" ? m : null, typeof m === "string" ? m : null]);
  }
}
export const finalize = (cls, official = true) => one(`select horsegpt.class_finalize($1, $2) n`, [cls, official]);
/** What each rider won, in cents, by name. */
export async function won(cls) {
  const r = await rows(`select rider_name, division, place, tie_count, money_cents::int cents from horsegpt.results where class_id = $1 and status in ('unofficial', 'official', 'corrected') order by time_seconds nulls last, score desc nulls last, rider_name`, [cls]);
  return r;
}
export const sum = (list, k = "cents") => list.reduce((a, r) => a + Number(r[k]), 0);
export const purse = async (cls) => Number((await one(`select purse_cents c from horsegpt.class_purse($1)`, [cls])).c);
export const ruleId = async (key) => { await asOwner(); return (await one(`select id from horsegpt.payout_rules where key = $1`, [key])).id; };
export async function staff(s, role) {
  const id = await member();
  await asOwner();
  await db.query(`insert into horsegpt.event_staff (event_id, user_id, role) values ($1, $2, $3)`, [s.event, id, role]);
  return id;
}
