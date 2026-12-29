import type { AreaSlug } from "@/lib/areas";
import { isAreaSlug } from "@/lib/areas";
import type { RepeatPlan } from "../domain/repeat-plan";

export type CalendarItem = {
  id: string; animalId: string | null; /** Every horse the item covers (animalId is the first). Empty = the whole barn. */ animalIds: string[]; area: AreaSlug; kind: string; title: string; notes: string | null;
  startsAt: string; allDay: boolean; repeatRule: string | null; seriesEnd: string | null;
  sourceKind: string | null; sourceId: string | null; status: "open" | "done" | "skipped";
  /** The date this occurrence was scheduled for (before any move): what calendar_complete needs. */
  occursAt: string;
  /** The time zone it was saved in. An all-day date is that zone's day, wherever the viewer is. */
  tz: string | null;
};

/** endsOn: the last day it touches, so a three-day show sits on all three. planWords: how it repeats, null for one date. */
export type Occurrence = CalendarItem & { on: string; next: boolean; endsOn: string; planWords: string | null; mine: boolean };

export type RangeRow = {
  event_id: string; occurs_at: string; ends_at?: string | null; original_at: string; title: string; kind: string; area_code: string; animal_id: string | null;
  status: string; all_day: boolean; repeat_freq: string; record_kind: string | null; notes: string | null; assignees?: string[] | null;
};

export type EventRow = {
  id: string; animal_id: string | null; area_code: string; kind: string; title: string; notes: string | null; starts_at: string; all_day: boolean; tz: string | null;
  repeat_freq: string; repeat_interval: number; repeat_count: number | null; repeat_until: string | null; repeat_byday: number[] | null; repeat_after_done_days: number | null; source_table: string | null; source_id: string | null; status: string;
};

export type CalendarFilter = { horseIds?: string[]; areas?: AreaSlug[] };

export type NewCalendarItem = {
  animalId: string | null; animalIds?: string[]; area: AreaSlug; kind: string; title: string; notes?: string | null;
  startsAt: string; allDay: boolean; repeatRule?: string | null; seriesEnd?: string | null;
  sourceKind?: string | null; sourceId?: string | null; barnId?: string | null;
  visibility?: "shared" | "private"; endsAt?: string | null; assignees?: string[];
  /** The full repeat plan (weekdays, or so many days after it's done). Wins over repeatRule and seriesEnd. */
  plan?: RepeatPlan;
  /** false: the caller sets the alerts itself, or wants none. Left out: a one-time date gets Admin's usual alert. */
  usualAlert?: boolean;
};

export const EVENT_COLS = "id,animal_id,area_code,kind,title,notes,starts_at,all_day,tz,repeat_freq,repeat_interval,repeat_count,repeat_until,repeat_byday,repeat_after_done_days,source_table,source_id,status";
export const ID_BATCH = 200;
export const RANGE_STEP_DAYS = 390;
export const MS_PER_DAY = 86_400_000;
export const CACHE_MS = 60_000;
export const LOOKBACK_DAYS = 365;
export const LOOKAHEAD_DAYS = 730;
export const TITLE_MAX = 200;
export const REMINDER_MINUTES_MAX = 525_600;
export const KIND_RX = /^[a-z_]{2,30}$/;
export const UUID_RX = /^[0-9a-f-]{36}$/i;
export const HI_PAD_DAYS = 2;

export const planOf = (e: Pick<EventRow, "repeat_freq" | "repeat_interval" | "repeat_count" | "repeat_until" | "repeat_byday" | "repeat_after_done_days">): RepeatPlan => ({
  freq: e.repeat_freq as RepeatPlan["freq"], interval: e.repeat_interval ?? 1, byday: e.repeat_byday ?? [], count: e.repeat_count, until: e.repeat_until, afterDoneDays: e.repeat_after_done_days ?? null,
});

const FREQ: Record<string, string> = { hourly: "HOURLY", daily: "DAILY", weekly: "WEEKLY", monthly: "MONTHLY", yearly: "YEARLY" };

export const toRule = (e: Pick<EventRow, "repeat_freq" | "repeat_interval" | "repeat_count">) =>
  FREQ[e.repeat_freq] ? `FREQ=${FREQ[e.repeat_freq]};INTERVAL=${e.repeat_interval ?? 1}${e.repeat_count ? `;COUNT=${e.repeat_count}` : ""}` : null;
export const sourceKind = (t: string | null) => (t === "care_records" ? "care_record" : t);
export const statusOf = (s: string) => (s === "done" || s === "skipped" ? s : "open") as CalendarItem["status"];
export const areaOf = (a: string): AreaSlug => (isAreaSlug(a) ? a : "calendar");

export function matchesFilter(i: Pick<CalendarItem, "area" | "animalIds">, f: CalendarFilter) {
  if (f.areas?.length && !f.areas.includes(i.area)) return false;
  if (f.horseIds?.length && i.animalIds.length && !i.animalIds.some((h) => f.horseIds!.includes(h))) return false;
  return true;
}
