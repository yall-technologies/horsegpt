// Shared seeding for the events and entries database tests (rls_events_*.mjs). Everything here is made up.
import { as, asOwner, db } from "./rls-harness.mjs";
import { member } from "./screen_gaps-helpers.mjs";

export const must = (ok, why) => { if (!ok) throw new Error(why); };
export const rows = async (sql, p = []) => (await db.query(sql, p)).rows;
export const one = async (sql, p = []) => (await rows(sql, p))[0];
export const signIn = (id) => as("authenticated", id);
export const setting = async (key, v) => { await asOwner(); await db.query(`update horsegpt.system_settings set value = $2::jsonb where key = $1`, [key, JSON.stringify(v)]); };
export const flag = async (key, on) => { await asOwner(); await db.query(`update horsegpt.feature_flags set enabled = $2 where key = $1`, [key, on]); };
export const find = async (p = {}) => rows(`select * from horsegpt.events_find($1)`, [JSON.stringify(p)]);

/** An approved producer with one published event in 20 days and one open class. */
export async function show({ name = "Sample Creek Classic", cls = {}, ev = {} } = {}) {
  const owner = await member();
  await asOwner();
  await db.query(`insert into horsegpt.producer_applications (user_id, org_name, status) values ($1, 'Sample Shows', 'approved')`, [owner]);
  await signIn(owner);
  const e = await one(`insert into horsegpt.events (name, slug, kind, starts_on, venue, city, state, status, entry_terms) values ($1, $2, 'show', current_date + 20, 'Sample Creek Arena', 'Sampleton', 'TX', 'published', $3) returning id, slug, venue_id`,
    [name, `sample-${Math.random().toString(36).slice(2, 10)}`, ev.entry_terms ?? null]);
  const c = await one(`insert into horsegpt.classes (event_id, name, entry_fee_cents, entry_limit, team_event) values ($1, 'Open 4D', 5000, $2, $3) returning id`, [e.id, cls.entry_limit ?? null, cls.team_event ?? false]);
  return { owner, event: e.id, slug: e.slug, venue: e.venue_id, cls: c.id };
}
export async function follow(a, b) {
  await signIn(a);
  await db.query(`insert into horsegpt.follows (target_kind, target_id) values ('member', $1)`, [b]);
}
export const takeIn = async (list) => { await as("service_role"); return one(`select * from horsegpt.events_take_in('wpra', $1)`, [JSON.stringify(list)]); };
export const enter = (event, lines, agreed = false) => [`select horsegpt.entries_send($1, $2, $3) ids`, [event, JSON.stringify(lines), agreed]];
