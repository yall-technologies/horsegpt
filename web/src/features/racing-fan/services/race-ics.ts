import "server-only";
import { ICS_ALARM_MIN, ICS_RACE_MIN } from "../config/limits";
import { oneRace } from "../data/races";
import { raceName, type Race } from "../domain/race";

const MINUTE_MS = 60_000;
const stamp = (d: Date) => d.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
const esc = (s: string) => s.replace(/\\/g, "\\\\").replace(/[,;]/g, (m) => `\\${m}`).replace(/\r?\n/g, "\\n");

/** One race as a calendar file, with a reminder before post time. */
function raceIcs(race: Race, startsAt: string, now: Date): string {
  // A show gives a class a day, so its time here is only when picks close.
  const title = esc(race.source === "show" ? `Picks close: ${raceName(race)}` : raceName(race));
  const start = new Date(startsAt), end = new Date(start.getTime() + ICS_RACE_MIN * MINUTE_MS);
  return [
    "BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//HorseGPT//Race picks//EN", "CALSCALE:GREGORIAN", "BEGIN:VEVENT",
    `UID:race-${race.id}@horsegpt.com`, `DTSTAMP:${stamp(now)}`, `DTSTART:${stamp(start)}`, `DTEND:${stamp(end)}`,
    `SUMMARY:${title}`, `LOCATION:${esc(race.track)}`,
    "BEGIN:VALARM", "ACTION:DISPLAY", `DESCRIPTION:${title}`, `TRIGGER:-PT${ICS_ALARM_MIN}M`, "END:VALARM",
    "END:VEVENT", "END:VCALENDAR",
  ].join("\r\n") + "\r\n";
}

/** The calendar file of one race. `file` is null when there is no such race or it has no post time; `failed` when it couldn't be read. */
export async function raceCalendar(cardId: string): Promise<{ file: string | null; failed: boolean }> {
  const { state, race } = await oneRace(cardId);
  return { file: race?.starts_at ? raceIcs(race, race.starts_at, new Date()) : null, failed: state !== "ok" && state !== "none" };
}
