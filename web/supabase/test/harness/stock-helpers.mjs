// Shared seeding helpers for the cattle and stock database tests (rls_stock_*.mjs).
import { randomUUID } from "node:crypto";
import { as, asOwner, db } from "./rls-harness.mjs";
import { barn, member } from "./screen_gaps-helpers.mjs";

export const must = (ok, why) => { if (!ok) throw new Error(why); };
export const rows = async (sql, params = []) => (await db.query(sql, params)).rows;
export const one = async (sql, params = []) => (await rows(sql, params))[0];
export const count = async (from, params = []) => (await one(`select count(*)::int n from horsegpt.${from}`, params)).n;
export const signIn = (id) => as("authenticated", id);
export const ref = () => randomUUID();
export const save = async (body, id = null) => (await one(`select horsegpt.stock_save($1, $2) id`, [id, { tag: `T${ref().slice(0, 6)}`, kind: "cattle", ...body }])).id;
export const herd = async (body, ids = []) => {
  const id = (await one(`select horsegpt.stock_herd_save(null, $1) id`, [{ name: `Herd ${ref().slice(0, 6)}`, ...body }])).id;
  if (ids.length) await db.query(`select horsegpt.stock_herd_put($1, $2, true)`, [id, ids]);
  return id;
};
export async function flag(key, on) {
  await asOwner();
  await db.query(`update horsegpt.feature_flags set enabled = $2 where key = $1`, [key, on]);
}
export async function setting(key, value) {
  await asOwner();
  await db.query(`update horsegpt.system_settings set value = $2 where key = $1`, [key, JSON.stringify(value)]);
}
/** Puts a new member on a barn's team with the rights given. */
export async function hand(barnId, rights = {}) {
  const id = await member();
  const r = { edit: false, money: false, health: true, ...rights };
  await db.query(`insert into horsegpt.barn_members (barn_id, user_id, role, can_edit, can_see_money, can_see_health, accepted_at) values ($1, $2, 'staff', $3, $4, $5, now())`,
    [barnId, id, r.edit, r.money, r.health]);
  return id;
}
/** An owner with a barn, two animals there and one kept private. The owner is signed in after. */
export async function ranch() {
  const owner = await member();
  const at = await barn(owner);
  await signIn(owner);
  const [a, b, own] = [await save({ barn_id: at }), await save({ barn_id: at }), await save({})];
  return { owner, at, a, b, own };
}
