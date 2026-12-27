import { longDate } from "@/lib/care-dates";
import type { EventRow } from "@/lib/data/events-extra";
import { eventLabelIn } from "@/lib/event-status";

// Small shared bits for the event screens.
export const eventDates = (e: Pick<EventRow, "starts_on" | "ends_on">) =>
  e.ends_on && e.ends_on !== e.starts_on ? `${longDate(e.starts_on)} to ${longDate(e.ends_on)}` : longDate(e.starts_on);
export const eventPlace = (e: Pick<EventRow, "venue" | "city" | "state">) => [e.venue, [e.city, e.state].filter(Boolean).join(", ")].filter(Boolean).join(" · ");
const STATUS_WORDS: Record<string, string> = {
  draft: "Draft", published: "Published", results_in: "Results in", final: "Final", cancelled: "Cancelled",
};
/** An event the office opened early isn't running yet, so "live" is said by its dates, in the event's time zone. */
export const statusWords = (e: Pick<EventRow, "status" | "starts_on" | "ends_on">, tz: string) =>
  e.status === "live" ? eventLabelIn({ startsOn: e.starts_on, endsOn: e.ends_on }, tz).label : STATUS_WORDS[e.status] ?? e.status;
export const timeIn = (iso: string, tz: string) =>
  new Intl.DateTimeFormat("en-US", { timeZone: tz, weekday: "short", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }).format(new Date(iso));
