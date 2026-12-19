import "server-only";
import { zonedToUtc } from "@/lib/care-dates";
import { getTz } from "@core/config/tz";
import { db, type Saved } from "@core/data/db";
import { friendly } from "./barn-team";
import { loadRows } from "@core/data/safe";
import { SIGN_IN, write } from "./barn-deep-shared";

// ---------------------------------------------------------------- chores: claim, series, one date
export async function claimChore(eventId: string, claim: boolean): Promise<Saved> {
  const { sb, userId } = await db();
  if (!userId) return SIGN_IN;
  const got = await sb.from("calendar_events").select("assignees").eq("id", eventId).limit(1);
  const cur = ((got.data?.[0] as { assignees?: string[] } | undefined)?.assignees ?? []) as string[];
  const next = claim ? [...new Set([...cur, userId])] : cur.filter((x) => x !== userId);
  const u = await sb.from("calendar_events").update({ assignees: next.slice(0, 20) }).eq("id", eventId).select("id");
  if (u.error) return { ok: false, error: friendly(u.error.message) };
  if (!u.data?.length) return { ok: false, error: "You can't take this one. Ask a manager to assign it to you." };
  return { ok: true, id: eventId };
}
export type SeriesEdit = { title: string; time: string | null; notes: string | null; assignees: string[]; repeat: "none" | "daily" | "weekly"; byday: number[] };
export async function editChoreSeries(eventId: string, v: SeriesEdit, firstDate: string): Promise<Saved> {
  const { sb, userId } = await db();
  if (!userId) return SIGN_IN;
  const tz = await getTz();
  const patch: Record<string, unknown> = { title: v.title.slice(0, 200), notes: v.notes, assignees: v.assignees.slice(0, 20), repeat_freq: v.repeat, repeat_byday: v.repeat === "weekly" && v.byday.length ? v.byday : null, all_day: !v.time };
  if (v.time) patch.starts_at = zonedToUtc(firstDate, v.time, tz);
  return write(sb.from("calendar_events").update(patch).eq("id", eventId).select("id"), "editChoreSeries");
}
/** Change one date only: that date is skipped and a one-time chore with the new details is added. */
export async function editChoreOnce(eventId: string, at: string, v: SeriesEdit, date: string, barn: string): Promise<Saved> {
  const { sb, userId } = await db();
  if (!userId) return SIGN_IN;
  const tz = await getTz();
  const ins = await sb.from("calendar_events").insert({ barn_id: barn, animal_id: null, area_code: "barn", kind: "chore", title: v.title.slice(0, 200), notes: v.notes, starts_at: zonedToUtc(date, v.time, tz), all_day: !v.time, tz, assignees: v.assignees.slice(0, 20), visibility: "shared", repeat_freq: "none", repeat_interval: 1 }).select("id").single();
  if (ins.error) return { ok: false, error: friendly(ins.error.message, "That didn't save. You may need edit access at this barn.") };
  const sk = await sb.rpc("calendar_complete", { p_event: eventId, p_occurs_at: at, p_action: "skip", p_note: "Changed for this day only" });
  return sk.error ? { ok: false, error: friendly(sk.error.message) } : { ok: true, id: String((ins.data as { id: string }).id) };
}
export async function skipChoreOnce(eventId: string, at: string): Promise<Saved> {
  const { sb, userId } = await db();
  if (!userId) return SIGN_IN;
  const r = await sb.rpc("calendar_complete", { p_event: eventId, p_occurs_at: at, p_action: "skip" });
  return r.error ? { ok: false, error: friendly(r.error.message) } : { ok: true, id: eventId };
}
export type ChoreSeries = { eventId: string; title: string; repeat: string; byday: number[]; interval: number; assignees: string[]; startsAt: string; notes: string | null };
export async function choreSeries(barn: string): Promise<ChoreSeries[]> {
  const { sb, userId } = await db();
  if (!userId) return [];
  const r = await loadRows<{ id: string; title: string; repeat_freq: string; repeat_byday: number[] | null; repeat_interval: number; assignees: string[] | null; starts_at: string; notes: string | null }>(
    sb.from("calendar_events").select("id,title,repeat_freq,repeat_byday,repeat_interval,assignees,starts_at,notes").eq("barn_id", barn).eq("kind", "chore").neq("repeat_freq", "none").neq("status", "cancelled").limit(200));
  return r.rows.map((x) => ({ eventId: x.id, title: x.title, repeat: x.repeat_freq, byday: x.repeat_byday ?? [], interval: x.repeat_interval, assignees: x.assignees ?? [], startsAt: x.starts_at, notes: x.notes }));
}
