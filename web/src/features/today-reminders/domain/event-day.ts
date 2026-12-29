import { safeTz, ymdIn } from "../../../../lib/care-dates.ts";

/**
 * The calendar day a date falls on. An all-day date (a shot due, papers running out) is saved as a moment in the time
 * zone of whoever saved it, so its day is read in that zone: a due date is the same day for everyone who looks.
 * A date with a time is read on the viewer's own clock.
 */
export function eventDay(at: string, allDay: boolean, savedTz: string | null | undefined, viewerTz: string): string {
  const known = savedTz && safeTz(savedTz) === savedTz;
  return ymdIn(at, allDay && known ? savedTz : viewerTz);
}
