import "server-only";
import { parseRepeat } from "@/lib/care-dates";
import { getTz } from "@core/config/tz";
import { db, savedError, type Saved } from "@core/data/db";
import { sameTimeOn } from "../domain/when";
import { usualAlert } from "../domain/usual-alert";
import { loadDaysheetRules } from "./load-daysheet-rules";
import { refused } from "./hg-error";
import { KIND_RX, REMINDER_MINUTES_MAX, TITLE_MAX, type CalendarItem, type NewCalendarItem } from "./calendar-types";

export async function addCalendarItem(i: NewCalendarItem): Promise<Saved> {
  const { sb, userId } = await db();
  if (!userId) return { ok: false, error: "Sign in again to save." };
  const r = parseRepeat(i.repeatRule);
  const kind = KIND_RX.test(i.kind) ? i.kind : "item";
  const horses = [...new Set([...(i.animalId ? [i.animalId] : []), ...(i.animalIds ?? [])])];
  const { data, error } = await sb.from("calendar_events").insert({
    barn_id: i.barnId ?? null, animal_id: horses[0] ?? null, area_code: i.area, kind, title: i.title.slice(0, TITLE_MAX), notes: i.notes ?? null,
    starts_at: i.startsAt, all_day: i.allDay, tz: await getTz(),
    ...(i.plan ? {
      repeat_freq: i.plan.freq, repeat_interval: i.plan.interval, repeat_count: i.plan.count, repeat_until: i.plan.until, repeat_byday: i.plan.byday.length ? i.plan.byday : null, repeat_after_done_days: i.plan.afterDoneDays,
    } : { repeat_freq: r ? r.freq.toLowerCase() : "none", repeat_interval: r?.interval ?? 1, repeat_count: r?.count ?? null, repeat_until: i.seriesEnd ?? null }),
    ...(i.endsAt ? { ends_at: i.endsAt } : {}), ...(i.assignees?.length ? { assignees: i.assignees } : {}),
    source_table: i.sourceKind === "care_record" ? "care_records" : i.sourceKind ?? null, source_id: i.sourceId ?? null, visibility: i.visibility ?? "shared",
  }).select("id").single();
  if (error || !data) return refused(error, "addCalendarItem");
  const id = (data as { id: string }).id;
  if (horses.length) {
    const { error: e2 } = await sb.from("calendar_event_animals").insert(horses.map((a) => ({ event_id: id, animal_id: a })));
    if (e2) {
      console.error("[care data] calendar_event_animals insert:", e2.message);
      if (horses.length > 1) return { ok: false, error: "Saved for the first horse only. The other horses didn't save: try adding them again." };
    }
  }
  const alert = usualAlert({ kind, repeats: Boolean(r) || (i.plan?.freq ?? "none") !== "none", allDay: i.allDay, startsAt: i.startsAt, wanted: i.usualAlert !== false }, await loadDaysheetRules(), Date.now());
  // The date is saved either way; an alert that didn't set is not worth losing it for.
  if (alert !== null) await addReminders(id, [alert]);
  return { ok: true, id };
}

export async function moveCalendarItem(item: CalendarItem, toYmd: string, tz: string): Promise<Saved> {
  const { sb } = await db();
  const { error } = await sb.rpc("calendar_complete", { p_event: item.id, p_occurs_at: item.occursAt, p_action: "move", p_move_to: sameTimeOn(item.startsAt, toYmd, tz, item.allDay) });
  if (error) return refused(error, "moveCalendarItem");
  return { ok: true, id: item.id };
}

export async function cancelCalendarItem(id: string): Promise<Saved> {
  const { sb, userId } = await db();
  if (!userId) return { ok: false, error: "Sign in again to save." };
  const { data, error } = await sb.from("calendar_events").update({ status: "cancelled" }).eq("id", id).select("id");
  if (error) return savedError(error, "cancelCalendarItem");
  if (!data?.length) return { ok: false, error: "You can't remove that item. Only the person who added it, or someone who can edit the horse, can." };
  return { ok: true, id };
}

export async function restoreCalendarItem(id: string): Promise<Saved> {
  const { sb, userId } = await db();
  if (!userId) return { ok: false, error: "Sign in again to save." };
  const { data, error } = await sb.from("calendar_events").update({ status: "open" }).eq("id", id).eq("status", "cancelled").select("id");
  if (error) return savedError(error, "restoreCalendarItem");
  if (!data?.length) return { ok: false, error: "That item is already back, or you can't change it." };
  return { ok: true, id };
}

/** Stops every reminder this member set for a date, in the app and by email. */
export async function stopReminders(itemId: string): Promise<Saved> {
  const { sb, userId } = await db();
  if (!userId) return { ok: false, error: "Sign in again to save." };
  for (const channel of ["email", "app"] as const) {
    const { error } = await sb.rpc("calendar_set_reminders", { p_event: itemId, p_minutes: [], p_channel: channel });
    if (error) return savedError(error, "stopReminders");
  }
  return { ok: true, id: itemId };
}

export async function addReminders(itemId: string, beforeMinutes: number[], channel: "app" | "email" = "app"): Promise<Saved> {
  const { sb, userId } = await db();
  if (!userId) return { ok: false, error: "Sign in again to save." };
  if (!beforeMinutes.length) return { ok: true, id: itemId };
  const { data: have } = await sb.from("event_reminders").select("minutes_before").eq("event_id", itemId).eq("user_id", userId).eq("channel", channel);
  const minutes = [...new Set([...((have ?? []) as { minutes_before: number }[]).map((r) => r.minutes_before), ...beforeMinutes.map((m) => Math.max(0, Math.min(REMINDER_MINUTES_MAX, Math.round(m))))])];
  const { error } = await sb.rpc("calendar_set_reminders", { p_event: itemId, p_minutes: minutes, p_channel: channel });
  if (error) return savedError(error, "addReminders");
  return { ok: true, id: itemId };
}
