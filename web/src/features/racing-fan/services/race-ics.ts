import "server-only";
import { ICS_ALARM_MIN, ICS_RACE_MIN } from "../config/limits";
import { oneRace } from "../data/races";
import { raceName, type Race } from "../domain/race";

const MINUTE_MS = 60_000;
const stamp = (d: Date) => d.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
const esc = (s: string) => s.replace(/\\/g, "\\\\").replace(/[,;]/g, (m) => `\\${m}`).replace(/\r?\n/g, "\\n");

/** One race as a calendar file, with a reminder before post time. */
function raceIcs(race: Race, startsAt: string, now: Date): string {
  const start = new Date(startsAt), end = new Date(start.getTime() + ICS_RACE_MIN * MINUTE_MS);
  return [
    "BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//HorseGPT//Race picks//EN", "CALSCALE:GREGORIAN", "BEGIN:VEVENT",
    `UID:race-${race.id}@horsegpt.com`, `DTSTAMP:${stamp(now)}`, `DTSTART:${stamp(start)}`, `DTEND:${stamp(end)}`,
    `SUMMARY:${esc(raceName(race))}`, `LOCATION:${esc(race.track)}`,
    "BEGIN:VALARM", "ACTION:DISPLAY", `DESCRIPTION:${esc(raceName(race))}`, `TRIGGER:-PT${ICS_ALARM_MIN}M`, "END:VALARM",
    "END:VEVENT", "END:VCALENDAR",
  ].join("\r\n") + "\r\n";
}

/** The calendar file of one race, or null when there is no such race or it has no post time. */
export async function raceCalendar(cardId: string): Promise<string | null> {
  const { race } = await oneRace(cardId);
  return race?.starts_at ? raceIcs(race, race.starts_at, new Date()) : null;
}
