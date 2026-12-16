import { longDate } from "@/lib/care-dates";
import type { EventRow } from "@/lib/data/events-extra";

// Small shared bits for the event screens.
export const eventDates = (e: Pick<EventRow, "starts_on" | "ends_on">) =>
  e.ends_on && e.ends_on !== e.starts_on ? `${longDate(e.starts_on)} to ${longDate(e.ends_on)}` : longDate(e.starts_on);
export const eventPlace = (e: Pick<EventRow, "venue" | "city" | "state">) => [e.venue, [e.city, e.state].filter(Boolean).join(", ")].filter(Boolean).join(" · ");
export const STATUS_WORDS: Record<string, string> = {
  draft: "Draft", published: "Published", live: "Running now", results_in: "Results in", final: "Final", cancelled: "Cancelled",
};
export const timeIn = (iso: string, tz: string) =>
  new Intl.DateTimeFormat("en-US", { timeZone: tz, weekday: "short", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }).format(new Date(iso));
