import "server-only";
import { ymdIn, zonedToUtc } from "@/lib/care-dates";
import { getTz } from "@core/config/tz";
import { db, type Saved } from "@core/data/db";
import { friendly } from "./barn-team";
import { daysOf } from "./calendar";
import { loadRows } from "@core/data/safe";
import { SIGN_IN, write } from "./barn-deep-shared";

// ---------------------------------------------------------------- chores: claim, series, one date
export async function claimChore(eventId: string, claim: boolean): Promise<Saved> {
  const { sb, userId } = await db();
  if (!userId) return SIGN_IN;
  const { error } = await sb.rpc("barn_take", { p_event: eventId, p_take: claim });
  return error ? { ok: false, error: friendly(error.message, "You can't take this one. Ask a manager to assign it to you.") } : { ok: true, id: eventId };
}
/** repeat "keep": how it repeats stays as it is, for a plan the form can't write, such as every 2 days or every month. */
export type SeriesEdit = { title: string; time: string | null; notes: string | null; assignees: string[]; repeat: "none" | "daily" | "weekly" | "keep"; byday: number[] };
export async function editChoreSeries(eventId: string, v: SeriesEdit, firstDate: string): Promise<Saved> {
  const { sb, userId } = await db();
  if (!userId) return SIGN_IN;
  const tz = await getTz();
  const patch: Record<string, unknown> = { title: v.title.slice(0, 200), notes: v.notes, assignees: v.assignees.slice(0, 20), all_day: !v.time };
  if (v.repeat !== "keep") Object.assign(patch, { repeat_freq: v.repeat, repeat_interval: 1, repeat_byday: v.repeat === "weekly" && v.byday.length ? v.byday : null });
  if (v.time) patch.starts_at = zonedToUtc(firstDate, v.time, tz);
  else {
    // With no time only the day counts: the same day leaves the start alone, another day moves it.
    const was = await sb.from("calendar_events").select("starts_at").eq("id", eventId).maybeSingle();
    if (was.error || !was.data) return { ok: false, error: was.error ? friendly(was.error.message) : "That chore isn't on the calendar." };
    if (ymdIn((was.data as { starts_at: string }).starts_at, tz) !== firstDate) patch.starts_at = zonedToUtc(firstDate, null, tz);
  }
  const { data, error } = await sb.from("calendar_events").update(patch).eq("id", eventId).select("id");
  if (error && /HG_/.test(error.message)) {
    const said = friendly(error.message);
    return { ok: false, error: `${said.charAt(0).toUpperCase()}${said.slice(1)}.` };
  }
  return write(Promise.resolve({ data, error }), "editChoreSeries");
}
/** Change one date only: the calendar puts a one-time chore in its place, with the horses, price, photo rule and points the chore had. */
export async function editChoreOnce(eventId: string, at: string, v: SeriesEdit, date: string, barn: string): Promise<Saved> {
  const { sb, userId } = await db();
  if (!userId) return SIGN_IN;
  const tz = await getTz();
  const was = await sb.rpc("calendar_item", { p_event: eventId, p_at: at });
  const item = was.data as { area: string; horses: { id: string }[] } | null;
  if (was.error || !item) return { ok: false, error: was.error ? friendly(was.error.message) : "That chore isn't on the calendar." };
  const form = { title: v.title.slice(0, 200), notes: v.notes, area_code: item.area, starts_at: zonedToUtc(date, v.time, tz), all_day: !v.time, tz, visibility: "shared", barn_id: barn, assignees: v.assignees.slice(0, 20), horses: item.horses.map((h) => h.id) };
  const r = await sb.rpc("calendar_save", { p_event: eventId, p_at: at, p_scope: "one", p_new: form });
  return r.error ? { ok: false, error: friendly(r.error.message, "That didn't save. You may need edit access at this barn.") } : { ok: true, id: String(r.data) };
}
export async function skipChoreOnce(eventId: string, at: string): Promise<Saved> {
  const { sb, userId } = await db();
  if (!userId) return SIGN_IN;
  const r = await sb.rpc("calendar_complete", { p_event: eventId, p_occurs_at: at, p_action: "skip" });
  return r.error ? { ok: false, error: friendly(r.error.message) } : { ok: true, id: eventId };
}
export type ChoreSeries = { eventId: string; title: string; repeat: string; byday: number[]; interval: number; assignees: string[]; startsAt: string; allDay: boolean; notes: string | null; day: string };
export async function choreSeries(barn: string): Promise<ChoreSeries[]> {
  const { sb, userId } = await db();
  if (!userId) return [];
  const tz = await getTz();
  const r = await loadRows<{ id: string; title: string; repeat_freq: string; repeat_byday: number[] | null; repeat_interval: number; assignees: string[] | null; starts_at: string; all_day: boolean; notes: string | null }>(
    sb.from("calendar_events").select("id,title,repeat_freq,repeat_byday,repeat_interval,assignees,starts_at,all_day,notes").eq("barn_id", barn).neq("repeat_freq", "none").neq("status", "cancelled").limit(200));
  const dated = await daysOf(r.rows.map((x) => ({ ...x, event_id: x.id, occurs_at: x.starts_at, all_day: x.all_day })), tz);
  return dated.map((x) => ({ eventId: x.id, title: x.title, repeat: x.repeat_freq, byday: x.repeat_byday ?? [], interval: x.repeat_interval, assignees: x.assignees ?? [], startsAt: x.starts_at, allDay: x.all_day, notes: x.notes, day: x.day }));
}
