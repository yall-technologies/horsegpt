// Shared seeding for the riding app's database tests (rls_riding_app_*.mjs).
import { db, as, asOwner } from "./rls-harness.mjs";
import { birthDate, linkParent, member } from "./profiles_social-helpers.mjs";

export const one = async (sql, p = []) => (await db.query(sql, p)).rows[0];
export const rows = async (sql, p = []) => (await db.query(sql, p)).rows;
export const cnt = async (table, where = "true", p = []) => Number((await one(`select count(*) n from horsegpt.${table} where ${where}`, p)).n);
export const me = (id) => as("authenticated", id);
export const LINE = { type: "LineString", coordinates: [[-100, 40, 1000], [-100.001, 40, 2000], [-100.02, 40, 3000]] };

/** A rider, a stranger, someone the rider blocked, a teen and the teen's linked parent. */
export async function people() {
  await asOwner();
  const [rider, stranger, blocked, parent] = [await member(), await member(), await member(), await member()];
  const teen = await member({ is_18_plus: false, birth_date: birthDate(15) });
  await asOwner();
  await linkParent(parent, teen);
  await me(rider);
  await db.query("insert into horsegpt.blocks (blocker, blocked) values ($1, $2)", [rider, blocked]);
  return { rider, stranger, blocked, teen, parent };
}

export async function horse(owner) {
  await me(owner);
  return (await one("insert into horsegpt.animals (name, visibility) values ('Sample Dusty Echo', 'private') returning id")).id;
}

export async function addRow(table, row) {
  const cols = Object.keys(row);
  const marks = cols.map((_, i) => `$${i + 1}`).join(", ");
  return (await one(`insert into horsegpt.${table} (${cols.join(", ")}) values (${marks}) returning id`, Object.values(row))).id;
}

/** Saves a ride as its rider. */
export async function ride(rider, visibility, over = {}) {
  await me(rider);
  return addRow("training_logs", { kind: "ride", minutes: 30, distance_m: 5000, route: LINE, notes: "private words", ...over, visibility });
}

export async function flag(key, on) {
  await asOwner();
  await db.query("update horsegpt.feature_flags set enabled = $2 where key = $1", [key, on]);
}

export async function setting(key, value) {
  await asOwner();
  await db.query("update horsegpt.system_settings set value = $2::jsonb where key = $1", [key, JSON.stringify(value)]);
}
