// Pure Today-page grouping: personal reminders stay in Me; barn items split into overdue, today, this week and later.
import { addDays } from "../../../../lib/care-dates.ts";
import { DAYSHEET_DEFAULTS } from "../config/daysheet-defaults.ts";

/** endsOn: the last day it touches. A show that began yesterday and ends tomorrow is on today, not overdue. */
export type TodayLike = { kind: string; on: string; title: string; endsOn?: string };

export function splitTodayItems<T extends TodayLike>(items: T[], today: string, weekDays = DAYSHEET_DEFAULTS.dueWeekDays) {
  const weekEnd = addDays(today, weekDays);
  const mine = items.filter((o) => o.kind === "personal");
  const barnItems = items.filter((o) => o.kind !== "personal");
  const overdue = barnItems.filter((o) => (o.endsOn ?? o.on) < today);
  const dueToday = barnItems.filter((o) => o.on <= today && (o.endsOn ?? o.on) >= today);
  const thisWeek = barnItems.filter((o) => o.on > today && o.on <= weekEnd);
  const later = barnItems.find((o) => o.on > weekEnd) ?? null;
  return { mine, barnItems, overdue, dueToday, thisWeek, later, weekEnd };
}
