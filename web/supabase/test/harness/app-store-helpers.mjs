// Shared pieces for the App Store access tests (rls_app_store*.mjs): one app from a maker's first save to staff's answer.
import { as, asOwner, db } from "./rls-harness.mjs";
import { one, rows, WHY } from "./staff-helpers.mjs";

export const me = (uid) => as("authenticated", uid);
export const HEAD = { name: "Feed list", tagline: "Who eats what", description: "What each horse gets", category: "Barn & Care", icon: "farm", tone: "gold", can_copy: true };
export const BLOCKS = [
  { type: "field", key: "bales", label: "Bales", kind: "number", required: true }, { type: "field", key: "horse", label: "Horse", kind: "horse" },
  { type: "total", label: "All bales", how: "sum", field: "bales" }, { type: "history" },
];
export const flag = async (key, on) => { await asOwner(); await db.query(`update horsegpt.feature_flags set enabled = $2 where key = $1`, [key, on]); };
export const setting = async (key, n) => { await asOwner(); await db.query(`update horsegpt.system_settings set value = to_jsonb($2::int) where key = $1`, [key, n]); };
export const save = async (uid, id = null, head = {}, blocks = BLOCKS) => {
  await me(uid);
  return (await one(`select horsegpt.mini_app_save($1, $2, $3, 'A change') id`, [id, JSON.stringify({ ...HEAD, ...head }), JSON.stringify(blocks)])).id;
};
export const send = async (uid, id, on = true) => { await me(uid); return (await one(`select horsegpt.mini_app_send($1, $2) s`, [id, on])).s; };
export const open = async (uid, id, draft = false) => { await me(uid); return (await one(`select horsegpt.mini_app_open($1, $2) a`, [id, draft])).a; };
export const entry = async (uid, id, data, old = null) => { await me(uid); return (await one(`select horsegpt.mini_app_entry_save($1, $2, $3) id`, [id, old, JSON.stringify(data)])).id; };
export const decide = async (staff, id, pass, pct = 100) => {
  await me(staff);
  const v = (await rows(`select * from horsegpt.admin_mini_apps('waiting')`)).find((x) => x.id === id);
  return (await one(`select horsegpt.admin_mini_app_decide($1, $2, $3, $4, $5) s`, [v.version_id, v.mark, pass, pct, WHY])).s;
};
export const live = async (maker, staff) => { const id = await save(maker); await send(maker, id); await decide(staff, id, true); return id; };
export const FN = "horsegpt.mini_app_save(null, '{}', '[]')";

export const staffDo = async (staff, id, what, pct = null) => { await me(staff); await db.query(`select horsegpt.admin_mini_app_set($1, $2, $3, $4)`, [id, what, pct, WHY]); };
export const waitingRow = async (staff, id) => { await me(staff); return (await rows(`select * from horsegpt.admin_mini_apps('waiting')`)).find((x) => x.id === id); };
export const pass = (v, mark) => [`select horsegpt.admin_mini_app_decide($1, $2, true, 100, $3)`, [v.version_id, mark, WHY]];
export const goBack = (id) => [`select horsegpt.mini_app_manage($1, 'go_back')`, [id]];
