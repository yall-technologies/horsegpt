import "server-only";
import { db } from "@core/data/db";
import { loadRows, type Loaded } from "@core/data/safe";
import { eventDay } from "../domain/event-day";
import { eventZones } from "./calendar-range";
import { loadDaysheetRules } from "./load-daysheet-rules";

export type Reminder = { id: string; kind: string; title: string; event_id: string | null; occurs_at: string | null; /** The planned date the alert is about, which Done and the link need: another day can be at the same time. */ planned_at: string | null; due_at: string; status: string };
/** `day` is the day the item falls on; `allDay` has no time to show. */
export type ReminderOnDay = Reminder & { day: string; allDay: boolean };

export async function myReminders(tz: string): Promise<Loaded<ReminderOnDay>> {
  const { sb, userId } = await db();
  if (!userId) return { rows: [], state: "ok" };
  const rules = await loadDaysheetRules();
  const [rem, dates] = await Promise.all([
    loadRows<Omit<Reminder, "planned_at">>(sb.rpc("my_reminders", { p_limit: rules.upcomingLimit })), loadRows<{ id: string; planned_at: string | null }>(sb.rpc("my_alert_dates")),
  ]);
  const planned = new Map(dates.rows.map((d) => [d.id, d.planned_at]));
  const zones = await eventZones([...new Set(rem.rows.flatMap((x) => (x.event_id && x.occurs_at ? [x.event_id] : [])))]);
  return { ...rem, rows: rem.rows.map((x) => {
    const saved = x.event_id ? zones.get(x.event_id) : undefined, allDay = Boolean(x.occurs_at && saved?.allDay);
    return { ...x, planned_at: planned.get(x.id) ?? x.occurs_at, allDay, day: eventDay(x.occurs_at ?? x.due_at, allDay, saved?.tz, tz) };
  }) };
}

export async function dismissReminder(id: string): Promise<{ ok: true } | { ok: false; error: string }> {
  const { sb } = await db();
  const { error } = await sb.rpc("reminder_dismiss", { p_id: id });
  if (!error) return { ok: true };
  const m = /HG_[A-Z_]+: (.+)$/.exec(error.message ?? "");
  return { ok: false, error: m?.[1] ?? "That didn't save. Check your signal and try again." };
}
