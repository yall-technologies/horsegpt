// Shared seeding helpers for the CrewPay database tests (rls_crewpay_*.mjs).
import { as, db } from "./rls-harness.mjs";
import { asOwner, one, rows, world } from "./barn_care-helpers.mjs";

/** A barn that has set its state, kind of work and first day of the week. */
export async function place(state = "CA", kind = "farm", weekStarts = 0) {
  const w = await world();
  await as("authenticated", w.O.id);
  if (state) await db.query(`insert into horsegpt.crew_setup (barn_id, work_state, work_kind, week_starts) values ($1, $2, $3, $4)`, [w.barn, state, kind, weekStarts]);
  return w;
}
export async function worker(w, o = {}) {
  const p = { user: null, name: "Sam", type: "employee", by: "hour", rate: 2000, ...o };
  return (await one(`insert into horsegpt.money_crew (barn_id, user_id, name, worker_type, pay_by, rate_cents) values ($1, $2, $3, $4, $5, $6) returning id`, [w.barn, p.user, p.name, p.type, p.by, p.rate])).id;
}
/** Hours for days in a row from the first one. Zero means no work that day. */
export async function hours(crew, first, list, rate = 2000) {
  for (const [i, h] of list.entries()) {
    if (h) await db.query(`insert into horsegpt.money_work (crew_id, worked_on, qty, rate_cents) values ($1, $2::date + $3::int, $4, $5)`, [crew, first, i, h, rate]);
  }
}
export const start = async (w, from, through) => (await one(`select horsegpt.crew_run_start($1, $2, $3) id`, [w.barn, from, through])).id;
export const mark = (run, to, on = null, how = null) => db.query(`select horsegpt.crew_run_mark($1, $2, $3, $4)`, [run, to, on, how]);
export async function payOut(run, on = "2026-12-26") {
  await mark(run, "approved");
  await mark(run, "paid", on, "check");
}
/** The lines of a pay run as plain numbers, by name. */
export const lines = async (run) => (await rows(`select l.id, c.name, l.hours, l.overtime_hours ot, l.double_hours dbl, l.work_cents work, l.extra_cents extra, l.total_cents total, l.flags, l.weeks
  from horsegpt.crew_run_lines l join horsegpt.money_crew c on c.id = l.crew_id where l.run_id = $1 order by c.name`, [run]))
  .map((l) => ({ ...l, hours: Number(l.hours), ot: Number(l.ot), dbl: Number(l.dbl), work: Number(l.work), extra: Number(l.extra), total: Number(l.total) }));
export const nums = (l) => [l.hours, l.ot, l.dbl, l.work, l.extra, l.total];
export const flag = async (key, on) => { await asOwner(); await db.query(`update horsegpt.feature_flags set enabled = $2 where key = $1`, [key, on]); };
/** Puts a member on the barn's team, as if they had said yes to an invite, and has them follow the owner, which the message rule asks of an under-18. */
export async function onTeam(w, who) {
  await asOwner();
  await db.query(`insert into horsegpt.barn_members (barn_id, user_id, role, accepted_at) values ($1, $2, 'staff', now())`, [w.barn, who]);
  await db.query(`insert into horsegpt.follows (follower, target_kind, target_id) values ($1, 'member', $2)`, [who, w.O.id]);
}
