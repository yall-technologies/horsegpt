// Cards about the calendar when no kind of care is named: what is next, what a stretch of days holds, what is overdue.
import { addDays } from "../../../../../../lib/care-dates.ts";
import { covers, type CalendarEntry, type Card } from "../records.ts";
import { askedFor, during, listed, on, plural, unread } from "./format.ts";
import { about, label, type Ctx } from "./scope.ts";

const SOON_DAYS = 14;

/** Dates for the horses asked about, plus the whole barn's. */
function mine(ctx: Ctx): CalendarEntry[] {
  const ids = new Set(ctx.horses.map((h) => h.id));
  return ctx.records.calendar!.rows.filter((e) => !e.horseIds.length || e.horseIds.some((id) => ids.has(id))).sort((a, b) => a.on.localeCompare(b.on));
}

/** A period can hold many dates; all of a fortnight is worth reading. */
const MOST_DATES = 20;

/** The same title on the same day for several horses is one line. */
function together(rows: readonly CalendarEntry[]): CalendarEntry[] {
  const by = new Map<string, CalendarEntry>();
  for (const e of rows) {
    const key = `${e.on} ${e.title} ${e.status} ${e.horseIds.length ? "" : "barn"}`, seen = by.get(key);
    by.set(key, seen ? { ...seen, horseIds: [...new Set([...seen.horseIds, ...e.horseIds])] } : e);
  }
  return [...by.values()];
}
const lines = (ctx: Ctx, rows: readonly CalendarEntry[]) => {
  const all = together(rows).map((e) => line(ctx, e));
  return `${all.slice(0, MOST_DATES).join("; ")}${all.length > MOST_DATES ? `; and ${all.length - MOST_DATES} more` : ""}`;
};

function line(ctx: Ctx, e: CalendarEntry): string {
  const names = e.horseIds.flatMap((id) => ctx.records.horses.rows.filter((h) => h.id === id).map((h) => label(ctx, h)));
  return `${on(e.on, ctx.today)}: "${e.title}" (${names.join(", ") || "whole barn"})`;
}

/** A repeating item that is behind shows once, with how many dates are open. */
function behind(ctx: Ctx, rows: CalendarEntry[]): string[] {
  const groups = new Map<string, CalendarEntry[]>();
  for (const e of rows) groups.set(e.id, [...(groups.get(e.id) ?? []), e]);
  return [...groups.values()].map((g) => `${line(ctx, g[0]!)}${g.length > 1 ? `, ${g.length} dates still open` : ""}`);
}

export function calendarCards(ctx: Ctx): Card[] {
  const calendar = ctx.records.calendar, period = ctx.asked.period;
  if (!calendar) return [];
  const forWhom = ctx.named ? ` for ${about(ctx)}` : "";
  const card = (id: string, words: string[], asks: string, text: () => string): Card => ({
    id: `calendar-${id}`, words, asks, about: about(ctx), href: "/calendar",
    text: calendar.failed ? unread("calendar") : calendar.cut ? "There is too much on the calendar for me to read at once. The calendar page shows it all." : text(),
  });
  const open = () => mine(ctx).filter((e) => e.status === "open");
  /** Dates still open from before today, so "what is due" never leaves them unsaid. */
  const stillBehind = (before: string) => {
    const count = behind(ctx, open().filter((e) => e.on < ctx.today && e.on < before)).length;
    return count ? ` ${plural(count, "item")} with an earlier date ${count === 1 ? "is" : "are"} still open too.` : "";
  };
  if (period) {
    if (!covers(calendar, period.start, period.end)) return [];
    return [card("period", ["what", "calendar", "schedule", "appointments", "due", "have", "going on", "coming up", "next"], `What is on the calendar${forWhom}${askedFor(period)}?`, () => {
      const rows = mine(ctx).filter((e) => e.status !== "skipped" && e.on >= period.start && e.on <= period.end);
      const still = rows.filter((e) => e.status === "open"), done = rows.filter((e) => e.status === "done");
      const head = still.length ? `Open on the calendar${forWhom}${during(period)}: ${lines(ctx, still)}.` : `Nothing is still open on the calendar${forWhom}${during(period)}.`;
      return `${done.length ? `${head} Marked done: ${lines(ctx, done)}.` : head}${stillBehind(period.start)}`;
    })];
  }
  return [
    card("next", ["next", "coming up", "upcoming", "appointment", "due", "soon", "schedule", "calendar"], `What is coming up next on the calendar${forWhom}?`, () => {
      const rows = open().filter((e) => e.on >= ctx.today), soon = rows.filter((e) => e.on <= addDays(ctx.today, SOON_DAYS));
      const show = soon.length ? soon : rows.slice(0, 1);
      const head = show.length ? `Coming up on the calendar${forWhom}: ${lines(ctx, show)}.` : `Nothing open is on the calendar${forWhom} in the year ahead.`;
      return `${head}${stillBehind(ctx.today)}`;
    }),
    card("overdue", ["overdue", "past due", "behind", "missed", "late", "due", "past"], `What is overdue on the calendar${forWhom}?`, () => {
      const late = open().filter((e) => e.on < ctx.today);
      return late.length ? `Still open with a past date${forWhom}: ${behind(ctx, late).join("; ")}.` : `Nothing from the past year is still open on the calendar${forWhom}.`;
    }),
  ];
}
