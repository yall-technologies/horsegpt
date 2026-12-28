// A member with something in every place Admin and Support keeps, and the four staff people who touched it.
// Shared by rls_admin_joined.mjs and rls_admin_deletes.mjs.
import { as, asOwner, db } from "./rls-harness.mjs";
import { admin, member, one, promptWith, rows, WHY } from "./staff-helpers.mjs";

export const set = (source, key, value) => one(`select horsegpt.admin_rule_set($1, $2, $3::jsonb, $4) r`, [source, key, JSON.stringify(value), WHY]);
export const flag = async (key, on) => { await asOwner(); await db.query(`update horsegpt.feature_flags set enabled = $2 where key = $1`, [key, on]); };
export const post = async (m, body) => { await as("authenticated", m); return (await one(`insert into horsegpt.posts (body) values ($1) returning id`, [body])).id; };
/** Reported by `by`, hidden by `h`. */
export const hide = async (h, by, kind, id) => {
  await as("authenticated", by); await db.query(`select horsegpt.report_item($1, $2, 'spam')`, [kind, id]); await asOwner();
  const r = await one(`select id from horsegpt.reports where target_id = $1 order by created_at desc limit 1`, [id]);
  await as("authenticated", h); await db.query(`select horsegpt.admin_resolve_report($1, 'hide', 'Looks like spam')`, [r.id]);
};
export const ask = async (m, kind, id) => { await as("authenticated", m); await db.query(`select horsegpt.second_look_ask($1, $2, 'It is only a horse photo')`, [kind, id]); };
export const looks = () => rows(`select * from horsegpt.admin_second_looks()`);

export async function world() {
  const [m, other] = [await member(), await member()], [h, h2, o] = [await admin(), await admin(), await admin("owner")], w = { m, other, h, h2, o }, agent = await promptWith("chat.agent", "Be kind.");
  await as("authenticated", h); await db.query(`select horsegpt.admin_word_set('zorkle', 'flag', $1)`, [WHY]); await flag("word_list", true);
  await as("authenticated", o); await db.query(`select horsegpt.admin_sort_rule_save(null, $1, $2)`, [{ name: "Hay tickets", words: ["hay"], assign_to: h, add_label: "hay" }, WHY]);
  await as("authenticated", m); for (const words of ["Where is my hay", "More hay please"]) await db.query(`select * from horsegpt.support_ticket_create('other', 'Need help', $1)`, [words]);
  await asOwner(); w.ticket = (await one(`select id from horsegpt.support_tickets where user_id = $1 order by ticket_no limit 1`, [m])).id;
  await as("authenticated", h); await db.query(`select horsegpt.admin_support_reply($1, 'We are looking')`, [w.ticket]); await asOwner(); await db.query(`update horsegpt.support_tickets set status = 'closed' where id = $1`, [w.ticket]);
  await as("authenticated", m); await db.query(`select horsegpt.support_rate($1, 'good', 'Quick answer')`, [w.ticket]);
  const say = async (who, body) => { await as("authenticated", who); return (await one(`insert into horsegpt.area_suggestions (area, body) values ('tools', $1) returning id`, [body])).id; };
  [w.mine, w.theirs] = [await say(m, "A hay counter"), await say(other, "Count my hay")];
  await as("authenticated", h); await db.query(`select horsegpt.admin_suggestion_answer($1, 'planned', 'Good idea', null, null, $2)`, [w.mine, WHY]); await db.query(`select horsegpt.admin_suggestion_answer($1, 'heard', null, null, $2, $3)`, [w.theirs, w.mine, WHY]);
  await db.query(`select horsegpt.admin_note_add($1, 'Called about hay')`, [m]); await as("authenticated", h2); await db.query(`select horsegpt.admin_note_add($1, 'Called again')`, [m]);
  await as("authenticated", m); w.page = (await one(`insert into horsegpt.profiles (kind, name, slug) values ('farm', 'Sample Hay Barn', 'sample-hay-' || substr(gen_random_uuid()::text, 1, 8)) returning id`)).id;
  w.settled = await post(m, "My good horse"); w.asked = await post(m, "My other horse"); w.flagged = await post(m, "A zorkle for sale");
  for (const [kind, id] of [["post", w.settled], ["post", w.asked], ["profile", w.page]]) { await hide(h, other, kind, id); await ask(m, kind, id); }
  await as("authenticated", h2); const [first] = (await looks()).filter((x) => x.target_id === w.settled); await db.query(`select horsegpt.admin_second_look_decide($1, 'keep', 'Looked at it again')`, [first.id]);
  await as("authenticated", h); await set("switch", "maintenance_mode", true); await set("switch", "maintenance_mode", false);
  await db.query(`select horsegpt.admin_rule_plan('prompt', 'chat.agent', $1, $2)`, [JSON.stringify(agent), WHY]);
  await db.query(`select horsegpt.admin_rule_plan('switch', 'maintenance_mode', 'true', $1, now() + interval '1 day')`, [WHY]);
  await as("authenticated", o); const { id } = await one(`select id from horsegpt.admin_rule_plans() where rule_key = 'chat.agent'`); await db.query(`select horsegpt.admin_rule_decide($1, 'no')`, [id]);
  await set("switch", "cash_money_on", !(await one(`select value from horsegpt.admin_rules() where source = 'switch' and rule_key = 'cash_money_on'`)).value);
  await db.query(`select horsegpt.admin_help_save(null, $1, $2)`, [{ slug: "sample-article", title: "Sample article", body: "Words", area: "safety", published: true, sort: 5 }, WHY]);
  await db.query(`select horsegpt.admin_impersonation_start($1, 'They said yes on the phone')`, [m]); await asOwner(); return w;
}
