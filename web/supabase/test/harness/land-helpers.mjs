// Shared by the land and ranch access tests: people around one farm, and the same questions asked of every table.
import { randomUUID } from "node:crypto";
import { db, as, asOwner, check } from "./rls-harness.mjs";
import { assert, member, one } from "./profiles_social-helpers.mjs";

export { randomUUID, db, as, asOwner, check, assert, member, one };
export const rows = async (sql, params = []) => (await db.query(sql, params)).rowCount;
export const signedIn = (uid) => as("authenticated", uid);

/** Runs it and gives the words of the refusal, or null when it worked. What it did is kept only when it worked. */
export async function refusal(sql, params = []) {
  await db.query("savepoint s");
  try { await db.query(sql, params); await db.query("release savepoint s"); return null; }
  catch (e) { await db.query("rollback to savepoint s"); return e.message; }
}
export async function refused(sql, params, pattern) {
  const said = await refusal(sql, params);
  assert(said !== null, `this should be refused: ${sql}`);
  assert(pattern.test(said), `refused for the wrong reason: ${said}`);
}
/** Puts a row in as whoever is signed in and gives it back. */
export async function add(table, values) {
  const keys = Object.keys(values);
  return one(`insert into horsegpt.${table} (${keys.join(", ")}) values (${keys.map((_, i) => `$${i + 1}`).join(", ")}) returning *`,
    Object.values(values).map((v) => (v !== null && typeof v === "object" && !Array.isArray(v) ? JSON.stringify(v) : v)));
}
/** A farm with its owner, a helper who may edit, one who may only look, one who also sees money, a client, and a stranger. */
export async function farmPeople() {
  await asOwner();
  const p = {};
  for (const who of ["owner", "editor", "viewer", "money", "client", "stranger"]) p[who] = await member();
  p.farm = (await one("insert into horsegpt.profiles (owner_id, kind, slug, name) values ($1, 'farm', $2, 'Test Farm') returning id", [p.owner, `t-${randomUUID()}`])).id;
  for (const [who, role, edit, money] of [["editor", "staff", true, false], ["viewer", "staff", false, false], ["money", "manager", true, true], ["client", "client", true, true]]) {
    await db.query("insert into horsegpt.barn_members (barn_id, user_id, role, can_edit, can_see_money, accepted_at) values ($1, $2, $3, $4, $5, now())", [p.farm, p[who], role, edit, money]);
  }
  return p;
}
/**
 * One table, asked the same way each time. `sees` and `edits` name who may, of the farm's people, once the owner shares the row with the farm.
 * `make(p, farm)` puts one row in as the owner and gives it back; `change` is one column set to a value the table takes.
 */
export function tableRules(table, { make, change, sees = ["owner", "editor", "viewer", "money"], edits = ["owner", "editor", "money"], removes = edits, anon = true }) {
  const all = ["owner", "editor", "viewer", "money", "client", "stranger"];
  const [col, value] = change;
  return check(`${table}: only the right people on a farm see it, change it and remove it`, async () => {
    const p = await farmPeople();
    await signedIn(p.owner);
    const own = await make(p, null), shared = await make(p, p.farm);
    for (const who of all) {
      await signedIn(p[who]);
      const see = await rows(`select 1 from horsegpt.${table} where id = $1`, [shared.id]), mine = await rows(`select 1 from horsegpt.${table} where id = $1`, [own.id]);
      assert(see === (sees.includes(who) ? 1 : 0), `${who} sees ${see} shared`);
      assert(mine === (who === "owner" ? 1 : 0), `${who} sees ${mine} of the owner's private row`);
      const tryIt = async (sql, params) => { await db.query("savepoint t"); try { return await rows(sql, params); } catch { return 0; } finally { await db.query("rollback to savepoint t"); } };
      const changed = await tryIt(`update horsegpt.${table} set ${col} = $2 where id = $1`, [shared.id, value]), gone = await tryIt(`delete from horsegpt.${table} where id = $1`, [shared.id]);
      assert(changed === (edits.includes(who) ? 1 : 0), `${who} changed ${changed}`);
      assert(gone === (removes.includes(who) ? 1 : 0), `${who} removed ${gone}`);
      if (who !== "owner") assert(await tryIt(`update horsegpt.${table} set ${col} = $2 where id = $1`, [own.id, value]) === 0, `${who} changed the owner's private row`);
    }
    if (anon) { await as("anon", null); await refused(`select 1 from horsegpt.${table}`, [], /permission denied/); }
  });
}
/** Every row belongs to whoever wrote it: nobody can save as someone else, or hand a row over. */
export function ownRules(table, make) {
  return check(`${table}: a row can't be saved as someone else, or put under a farm the member doesn't help run`, async () => {
    const p = await farmPeople();
    await signedIn(p.owner);
    const row = await make(p, null);
    await db.query(`update horsegpt.${table} set owner_id = $2 where id = $1`, [row.id, p.owner]);
    const taken = await refusal(`update horsegpt.${table} set owner_id = $2 where id = $1`, [row.id, p.stranger]);
    await asOwner();
    assert(taken !== null || (await one(`select owner_id from horsegpt.${table} where id = $1`, [row.id])).owner_id === p.owner, "the row changed hands");
    if ("farm_id" in row) {
      await signedIn(p.stranger);
      const said = await make(p, p.farm).then(() => null, (e) => e.message);
      assert(said && /HG_NOT_YOURS|row-level security/.test(said), `a stranger saved under the farm: ${said}`);
    }
  });
}
