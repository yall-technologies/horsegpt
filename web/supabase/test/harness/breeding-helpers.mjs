// Shared by the breeding app's database tests. Made-up people and horses only.
import { as, asOwner, db } from "./rls-harness.mjs";
import { birthDate, linkParent, member, one } from "./profiles_social-helpers.mjs";

export const YEAR = new Date().getFullYear();
export const enter = async (uid) => { await asOwner(); await as("authenticated", uid); };
export const val = async (sql, args = []) => Object.values((await db.query(sql, args)).rows[0] ?? { x: null })[0];
export const rows = async (sql, args = []) => (await db.query(sql, args)).rows;
export const same = (got, want, what) => { if (JSON.stringify(got) !== JSON.stringify(want)) throw new Error(`${what}: ${JSON.stringify(got)}, expected ${JSON.stringify(want)}`); };
export const setting = async (key, value) => { await asOwner(); await db.query("update horsegpt.system_settings set value = $2::jsonb where key = $1", [key, JSON.stringify(value)]); };
/** What the database refuses with, or "worked". */
export async function said(sql, args = []) {
  await db.query("savepoint said");
  try { await db.query(sql, args); await db.query("release savepoint said"); return "worked"; }
  catch (e) { await db.query("rollback to savepoint said"); return /HG_[A-Z_]+/.exec(e.message)?.[0] ?? (/permission denied|row-level security/.exec(e.message) ? "refused" : e.message); }
}

export const person = async (extra) => { await asOwner(); return member(extra); };
export const teen = () => person({ is_18_plus: false, birth_date: birthDate(15) });
export const parentOf = async (child) => { const parent = await person(); await linkParent(parent, child); return parent; };
export async function befriend(a, b) {
  for (const [x, y] of [[a, b], [b, a]]) { await enter(x); await db.query("insert into horsegpt.follows (target_kind, target_id) values ('member', $1)", [y]); }
}
export async function horse(owner, name, sex, visibility = "members") {
  await enter(owner);
  return (await one("insert into horsegpt.animals (name, sex, visibility) values ($1, $2, $3) returning id", [name, sex, visibility])).id;
}
/** A stallion taking bookings this season. */
export async function stallion(owner, { places = null, details = "", season = "" } = {}) {
  const id = await horse(owner, "Sample Oak Reign", "stallion");
  await db.query(`insert into horsegpt.stallion_details (animal_id, accepting_bookings, methods) values ($1, true, '{fresh_cooled,frozen}')`, [id]);
  if (details) await db.query(`update horsegpt.stallion_details set ${details} where animal_id = $1`, [id]);
  await db.query("insert into horsegpt.stallion_seasons (animal_id, season_year, fee_cents, places) values ($1, $2, 150000, $3)", [id, YEAR, places]);
  if (season) await db.query(`update horsegpt.stallion_seasons set ${season} where animal_id = $1`, [id]);
  return id;
}
export async function tie(animal, who, role) {
  await asOwner();
  await db.query("insert into horsegpt.animal_ties (animal_id, party_user_id, role, permission, status, created_by) values ($1, $2, $3, 'view', 'active', $2)", [animal, who, role]);
}
export const ASK = "select horsegpt.stallion_booking_request($1, $2, null, null, 'fresh_cooled', $3, $4)";
export async function ask(who, stud, mare, note = null) { await enter(who); return val(ASK, [stud, mare, YEAR, note]); }
export async function answer(who, booking, what, note = null) { await enter(who); return val("select horsegpt.breeding_booking_answer($1, $2, $3)", [booking, what, note]); }
export const booking = async (id) => { await asOwner(); return one("select * from horsegpt.breedings where id = $1", [id]); };
/** Two members, his stallion, her mare and an accepted booking. */
export async function booked(options) {
  const [stud, mareOwner] = [await person(), await person()];
  const him = await stallion(stud, options);
  const mare = await horse(mareOwner, "Sample Willow Fern", "mare");
  const id = await ask(mareOwner, him, mare);
  await answer(stud, id, "accepted");
  return { stud, mareOwner, him, mare, id };
}
