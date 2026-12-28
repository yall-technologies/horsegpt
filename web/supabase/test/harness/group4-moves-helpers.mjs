// Shared pieces for rls_group4_moves.mjs and rls_group4_once.mjs: a repeating barn chore with a client, a price, a photo rule and points that also writes a
// medication record, and what a person can do with it on the calendar and in Barn.
import { asOwner, check, db, finish } from "./rls-harness.mjs";
import { one, rows } from "./barn_care-helpers.mjs";
import { call, chore, ranch } from "./barn-app-helpers.mjs";

export const TZ = "America/Chicago", FIRST = 7, LAST = 11, D = 9; // A daily chore, Monday Dec 7 to Friday Dec 11 2026. The day that is moved or changed is Wednesday.
export const at = async (n, clock = "09:00") => { await asOwner(); return (await one("select ($1::timestamp at time zone $2) t", [`2026-12-${String(n).padStart(2, "0")} ${clock}`, TZ])).t.toISOString(); };
export const same = (got, want, what) => { if (JSON.stringify(got) !== JSON.stringify(want)) throw new Error(`${what}: ${JSON.stringify(got)}, not ${JSON.stringify(want)}`); };
export const PLAN = { repeat_freq: "daily", repeat_interval: 1, repeat_until: `2026-12-${LAST}` };

export async function start(clock = "09:00", plan = PLAN) {
  const w = await ranch();
  const id = await chore(w.O, w, { ...plan, starts_at: await at(FIRST, clock), tz: TZ, animal_id: w.dash, area_code: "health", record_kind: "medication_dose" },
    { client_user_id: w.C.id, charge_cents: 900, needs_photo: true, for_kids: true, points: 5 });
  return { w, id };
}
export const list = async ({ w }) => (await call(w.O, "select event_id, occurs_at, original_at, status from horsegpt.calendar_range($1, $2, $3) where title = 'Clean stalls' order by occurs_at, original_at", [await at(1), await at(28), w.barn]));
// Each check is one transaction, where everything would happen at the very same moment. Between two taps a minute goes by here, as it does for a person.
export async function later({ w }) {
  await asOwner(); await db.query("set local session_replication_role = replica");
  const mine = "event_id in (select id from horsegpt.calendar_events where barn_id = $1)";
  await db.query(`update horsegpt.calendar_occurrences set done_at = done_at - interval '1 minute' where ${mine}`, [w.barn]);
  await db.query("update horsegpt.calendar_events set created_at = created_at - interval '1 minute', done_at = done_at - interval '1 minute' where barn_id = $1", [w.barn]);
  await db.query("update horsegpt.care_records set created_at = created_at - interval '1 minute' where animal_id = $1", [w.dash]);
  await db.query("set local session_replication_role = origin");
}
export const tap = async (s, sql, params) => { await later(s); return call(s.w.O, sql, params); };
export const act = (s, id, when, what, to = null) => tap(s, "select horsegpt.calendar_complete($1, $2, $3, $4)", [id, when, what, to]);
export const done = (s, id, when) => tap(s, "select horsegpt.chore_report($1, $2, 'done', null, $3)", [id, when, `barn/${s.w.barn}/sample.jpg`]);
export const back = (s, id, when) => tap(s, "select horsegpt.chore_reopen($1, $2)", [id, when]);
export const save = async (s, id, when, scope, starts, more = {}) => (await tap(s, "select horsegpt.calendar_save($1, $2, $3, $4::jsonb) id", [id, when, scope, JSON.stringify({
  title: "Clean stalls", area_code: "health", starts_at: starts, ends_at: null, all_day: false, tz: TZ, ...PLAN, visibility: "shared", barn_id: s.w.barn, assignees: [], horses: [s.w.dash], ...more })]))[0].id;
export const wrote = async (s) => {
  await asOwner();
  const r = await one(`select (select count(*)::int from horsegpt.barn_charges where barn_id = $1) bills, (select count(*)::int from horsegpt.care_records where animal_id = $2 and kind = 'medication_dose') doses,
    (select coalesce(sum(points), 0)::int from horsegpt.chore_reports where barn_id = $1) points, (select count(*)::int from horsegpt.chore_reports where barn_id = $1 and photo_path is not null) photos`, [s.w.barn, s.w.dash]);
  return [r.bills, r.doses, r.points / 5, r.photos];
};
/** What a person does with the list in front of them: everything that is still open is marked done, twice. */
export async function finishAll(s) {
  for (let i = 0; i < 2; i++) for (const x of (await list(s)).filter((y) => y.status === "open")) await done(s, x.event_id, x.original_at);
  const left = (await list(s)).filter((x) => x.status === "open");
  same(left.length, 0, "items still open after Done on all");
}
export const each = (n) => [n, n, n, n];
