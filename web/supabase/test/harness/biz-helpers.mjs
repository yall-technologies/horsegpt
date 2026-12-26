// Shared by the directory's database tests. Made-up people and businesses only.
import { as, asOwner, db } from "./rls-harness.mjs";
import { member, page } from "./profiles_social-helpers.mjs";

export const same = (got, want, what) => { if (JSON.stringify(got) !== JSON.stringify(want)) throw new Error(`${what}: ${JSON.stringify(got)}, expected ${JSON.stringify(want)}`); };
export const enter = async (uid) => { await asOwner(); await as("authenticated", uid); };
export const val = async (sql, args = []) => Object.values((await db.query(sql, args)).rows[0] ?? { x: null })[0];
/** Runs one database function as this member. */
export const run = async (uid, name, ...args) => {
  await enter(uid);
  const spots = args.map((_, i) => `$${i + 1}`).join(", ");
  return (await db.query(`select horsegpt.${name}(${spots}) as x`, args.map((a) => (a && typeof a === "object" && !Array.isArray(a) ? JSON.stringify(a) : a)))).rows.map((r) => r.x);
};
export const once = async (...a) => (await run(...a))[0];

/** A new member, made as the database owner whoever was signed in before. */
export const person = async (extra) => { await asOwner(); return member(extra); };
/** A claimed business with its owner. */
export async function business(kind = "farrier", { state = "UT", ...details } = {}) {
  const owner = await person({ first_name: "Sample", last_name: "Owner" });
  const id = await page(owner, "business", "members");
  await asOwner();
  await db.query("update horsegpt.profiles set service_kind = $2, state = $3, city = 'Sampleton', lat = 40.0, lng = -111.0, claim_status = 'claimed', name = 'Sample Hoof Care' where id = $1", [id, kind, state]);
  if (Object.keys(details).length) await run(owner, "biz_save", id, details);
  return { id, owner };
}
/** The row counts of these tables as this member may read them. */
export async function counts(uid, tables) {
  await enter(uid);
  const out = {};
  for (const t of tables) out[t] = Number(await val(`select count(*) from horsegpt.${t}`));
  return out;
}
/** Sets a page field only the app's own steps may change. */
export async function force(id, column, value) {
  await asOwner();
  await db.query("select set_config('horsegpt.allow_page_admin', 'on', true)");
  await db.query(`update horsegpt.profiles set ${column} = $2 where id = $1`, [id, value]);
  await db.query("select set_config('horsegpt.allow_page_admin', 'off', true)");
}
