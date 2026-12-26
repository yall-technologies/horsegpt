import "server-only";
import { addDays, ymdIn, zonedToUtc } from "@/lib/care-dates";
import { type Entry, type Shift, handoffBody, isHandoff, handoffText } from "@/lib/barn-hours";
import { getTz } from "@core/config/tz";
import { db, type Saved } from "@core/data/db";
import { loadRows, type Loaded } from "@core/data/safe";
import { friendly } from "./barn-team";
import { SIGN_IN, write } from "./barn-deep-shared";
import { calendarRangeCached } from "./calendar";

// ---------------------------------------------------------------- team: shifts, clock, hand-offs
type Occ = { event_id: string; occurs_at: string; ends_at: string | null; title: string; kind: string; assignees: string[] | null; status: string };
export async function listShifts(barn: string, weekStart: string): Promise<Loaded<Shift>> {
  const { sb, userId } = await db();
  if (!userId) return { rows: [], state: "ok" };
  const tz = await getTz();
  const r = await loadRows<Occ>(calendarRangeCached({ p_from: `${addDays(weekStart, -1)}T00:00:00Z`, p_to: `${addDays(weekStart, 8)}T00:00:00Z`, p_barn: barn, p_animals: null, p_areas: ["staff"] }));
  const days = Array.from({ length: 7 }, (_, i) => addDays(weekStart, i));
  const hm = (iso: string) => new Date(iso).toLocaleTimeString("en-GB", { timeZone: tz, hour: "2-digit", minute: "2-digit" });
  return { state: r.state, rows: r.rows.filter((x) => x.kind === "shift" && x.status !== "cancelled" && days.includes(ymdIn(x.occurs_at, tz)))
    .map((x) => ({ eventId: x.event_id, userIds: x.assignees ?? [], date: ymdIn(x.occurs_at, tz), start: hm(x.occurs_at), end: x.ends_at ? hm(x.ends_at) : null, title: x.title })).sort((a, b) => `${a.date}${a.start}`.localeCompare(`${b.date}${b.start}`)) };
}
export async function addShift(i: { barn: string; date: string; start: string; end: string; assignees: string[]; title: string; repeatWeekly: boolean }): Promise<Saved> {
  const { sb, userId } = await db();
  if (!userId) return SIGN_IN;
  const tz = await getTz();
  const { data, error } = await sb.from("calendar_events").insert({
    barn_id: i.barn, animal_id: null, area_code: "staff", kind: "shift", title: i.title.slice(0, 200) || "Shift", starts_at: zonedToUtc(i.date, i.start, tz), ends_at: zonedToUtc(i.date, i.end, tz),
    all_day: false, tz, assignees: i.assignees.slice(0, 20), visibility: "shared", repeat_freq: i.repeatWeekly ? "weekly" : "none", repeat_interval: 1,
  }).select("id").single();
  if (error || !data) return { ok: false, error: friendly(error?.message, "That didn't save. You may need edit access at this barn.") };
  return { ok: true, id: (data as { id: string }).id };
}
export async function deleteEvent(id: string): Promise<Saved> {
  const { sb } = await db();
  return write(sb.from("calendar_events").delete().eq("id", id).select("id"), "deleteEvent");
}
export async function clockOpen(barn: string): Promise<{ since: string } | null> {
  const { sb, userId } = await db();
  if (!userId) return null;
  const r = await loadRows<{ clock_in: string }>(sb.from("time_entries").select("clock_in").eq("barn_id", barn).eq("user_id", userId).is("clock_out", null).limit(1));
  return r.rows[0] ? { since: r.rows[0].clock_in } : null;
}
export type ClockAsk = { note: string | null; lat?: number | null; lng?: number | null; why?: string | null };
/** Clocks in. A barn that asks people to be there answers with what it still needs: where the phone is, or why they're away. */
export async function clockIn(barn: string, i: ClockAsk): Promise<Saved & { ask?: "no_location" | "away"; feet?: number }> {
  const { sb, userId } = await db();
  if (!userId) return SIGN_IN;
  const { data, error } = await sb.rpc("barn_clock_in", { p_barn: barn, p_job: i.note, p_lat: i.lat ?? null, p_lng: i.lng ?? null, p_why: i.why ?? null });
  if (error) return { ok: false, error: friendly(error.message) };
  const back = data as { ask?: "no_location" | "away"; feet?: number };
  return { ok: true, id: barn, ...(back.ask ? { ask: back.ask, feet: back.feet } : {}) };
}
export async function clockOut(barn: string): Promise<Saved<number>> {
  const { sb, userId } = await db();
  if (!userId) return SIGN_IN;
  const { data, error } = await sb.rpc("clock_out", { p_barn: barn });
  return error ? { ok: false, error: friendly(error.message) } : { ok: true, id: Number(data ?? 0) };
}
export async function timeEntries(barn: string, from: string, to: string): Promise<Loaded<Entry>> {
  const { sb, userId } = await db();
  if (!userId) return { rows: [], state: "ok" };
  const r = await loadRows<{ user_id: string; clock_in: string; clock_out: string | null }>(
    sb.from("time_entries").select("user_id,clock_in,clock_out").eq("barn_id", barn).gte("clock_in", `${addDays(from, -1)}T00:00:00Z`).lte("clock_in", `${addDays(to, 1)}T23:59:59Z`).order("clock_in").limit(5000));
  return { state: r.state, rows: r.rows.map((e) => ({ userId: e.user_id, clockIn: e.clock_in, clockOut: e.clock_out })) };
}
export type Handoff = { id: string; by: string; at: string; text: string };
export async function listHandoffs(barn: string): Promise<Handoff[]> {
  const { sb, userId } = await db();
  if (!userId) return [];
  const r = await loadRows<{ id: string; sender_id: string; body: string; created_at: string; to_user_id: string | null }>(
    sb.from("barn_messages").select("id,sender_id,body,created_at,to_user_id").eq("barn_id", barn).is("to_user_id", null).like("body", "Hand-off:%").order("created_at", { ascending: false }).limit(20));
  return r.rows.filter((m) => isHandoff(m.body)).map((m) => ({ id: m.id, by: m.sender_id, at: m.created_at, text: handoffText(m.body) }));
}
export async function sendHandoff(barn: string, text: string): Promise<Saved> {
  const { sb, userId } = await db();
  if (!userId) return SIGN_IN;
  const { error } = await sb.rpc("barn_message_send", { p_barn: barn, p_body: handoffBody(text), p_to: null, p_animal: null });
  return error ? { ok: false, error: friendly(error.message) } : { ok: true, id: barn };
}
