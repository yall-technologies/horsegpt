import "server-only";
import { NextResponse } from "next/server";
import { getMe } from "@core/supabase/server";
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

/** GET /race-picks/<id>/ics, for signed-in members. A race with no post time has no file. */
export async function raceIcsGet(_: Request, { params }: { params: Promise<{ cardId: string }> }) {
  if (!(await getMe())) return NextResponse.json({ error: "Sign in first." }, { status: 401 });
  const { race } = await oneRace((await params).cardId);
  if (!race?.starts_at) return new NextResponse("Not found", { status: 404 });
  return new NextResponse(raceIcs(race, race.starts_at, new Date()), {
    headers: { "Content-Type": "text/calendar; charset=utf-8", "Content-Disposition": `attachment; filename="race.ics"`, "Cache-Control": "private, no-store" },
  });
}
