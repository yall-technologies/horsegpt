// Pure calendar query parsing and range maths for /calendar. Invalid dates and unknown views fall back safely.
import { addDays, addMonths, isYmd, startOfMonth, startOfWeek } from "../../../../lib/care-dates.ts";
import { DAYSHEET_DEFAULTS } from "../config/daysheet-defaults.ts";

export const CALENDAR_VIEWS = ["month", "week", "day", "list"] as const;
export type CalendarView = (typeof CALENDAR_VIEWS)[number];
export type CalendarSearch = { view?: string; d?: string; horse?: string | string[]; area?: string | string[]; add?: string };

const HORSE_FILTER_CAP = 200;
const MONTH_GRID_DAYS = 42;
const WEEK_LAST = 6;
const DAYS_IN_WEEK = 7;

const arr = (v: string | string[] | undefined) => (Array.isArray(v) ? v : v ? [v] : []);

export function parseCalendarView(view: string | undefined): CalendarView {
  return CALENDAR_VIEWS.find((v) => v === view) ?? "month";
}

export function parseCalendarDay(d: string | undefined, today: string): string {
  return d && isYmd(d) ? d : today;
}

export function parseHorseFilter(horse: string | string[] | undefined, known: ReadonlySet<string>): string[] {
  return arr(horse).filter((h) => known.has(h)).slice(0, HORSE_FILTER_CAP);
}

export function calendarRange(view: CalendarView, d: string, aheadDays = DAYSHEET_DEFAULTS.calendarAheadDays) {
  const monthStart = startOfWeek(startOfMonth(d));
  const range = view === "month" ? [monthStart, addDays(monthStart, MONTH_GRID_DAYS - 1)] as const
    : view === "week" ? [startOfWeek(d), addDays(startOfWeek(d), WEEK_LAST)] as const
    : view === "day" ? [d, d] as const
    : [d, addDays(d, aheadDays)] as const;
  const weekStart = startOfWeek(d);
  const agendaEnd = addDays(d, aheadDays);
  const from = [range[0], weekStart].sort()[0] ?? "";
  const to = [range[1], agendaEnd].sort().at(-1)!;
  return { monthStart, range, weekStart, agendaEnd, from, to };
}

export function calendarStep(view: CalendarView, d: string, n: number, aheadDays = DAYSHEET_DEFAULTS.calendarAheadDays): string {
  if (view === "month") return addMonths(startOfMonth(d), n);
  if (view === "week") return addDays(d, DAYS_IN_WEEK * n);
  if (view === "day") return addDays(d, n);
  return addDays(d, aheadDays * n);
}

export function calendarQuery(view: CalendarView, d: string, horses: string[], areas: string[], extra: Record<string, string> = {}): string {
  const q = new URLSearchParams();
  q.set("view", view);
  q.set("d", d);
  horses.forEach((h) => q.append("horse", h));
  areas.forEach((a) => q.append("area", a));
  for (const [k, v] of Object.entries(extra)) q.set(k, v);
  return `/calendar?${q}`;
}
