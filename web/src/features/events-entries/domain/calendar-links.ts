import { plusDays } from "./days.ts";

// "Add to my calendar" for a whole event: a file for a phone or computer, or a link that fills in Google or Outlook.
export type CalendarEvent = { id: string; name: string; starts_on: string; ends_on: string | null; place: string | null; url: string; closes_at?: string | null };

const LINE_MAX = 73; // calendar files allow 75 bytes a line; a carried-on line starts with one space
const compact = (ymd: string) => ymd.replaceAll("-", "");
const stamp = (d: Date) => `${d.toISOString().replace(/[-:]/g, "").slice(0, "20270109T120000".length)}Z`;
const esc = (s: string) => s.replace(/\\/g, "\\\\").replace(/[,;]/g, (m) => `\\${m}`).replace(/\r?\n/g, "\\n");
const fold = (line: string) => line.match(new RegExp(`.{1,${LINE_MAX}}`, "gu"))?.join("\r\n ") ?? "";

const allDay = (e: CalendarEvent, now: Date) => ["BEGIN:VEVENT", `UID:event-${e.id}@horsegpt.com`, `DTSTAMP:${stamp(now)}`,
  `DTSTART;VALUE=DATE:${compact(e.starts_on)}`, `DTEND;VALUE=DATE:${compact(plusDays(e.ends_on ?? e.starts_on, 1))}`, `SUMMARY:${esc(e.name)}`,
  ...(e.place ? [`LOCATION:${esc(e.place)}`] : []), `URL:${e.url}`, `DESCRIPTION:${esc(e.url)}`, "TRANSP:TRANSPARENT", "END:VEVENT"];
const closing = (e: CalendarEvent, now: Date) => (e.closes_at ? ["BEGIN:VEVENT", `UID:event-${e.id}-close@horsegpt.com`, `DTSTAMP:${stamp(now)}`,
  `DTSTART:${stamp(new Date(e.closes_at))}`, `DTEND:${stamp(new Date(e.closes_at))}`, `SUMMARY:${esc(`Entries close: ${e.name}`)}`, `URL:${e.url}`,
  "BEGIN:VALARM", "ACTION:DISPLAY", `DESCRIPTION:${esc(`Entries close: ${e.name}`)}`, "TRIGGER:-P1D", "END:VALARM", "END:VEVENT"] : []);

export function eventsIcs(events: CalendarEvent[], now = new Date()): string {
  return ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//HorseGPT//Events//EN", "CALSCALE:GREGORIAN", ...events.flatMap((e) => [...allDay(e, now), ...closing(e, now)]), "END:VCALENDAR"]
    .map(fold).join("\r\n") + "\r\n";
}
export function googleLink(e: CalendarEvent): string {
  const q = new URLSearchParams({ action: "TEMPLATE", text: e.name, dates: `${compact(e.starts_on)}/${compact(plusDays(e.ends_on ?? e.starts_on, 1))}`, details: e.url, ...(e.place ? { location: e.place } : {}) });
  return `https://calendar.google.com/calendar/render?${q}`;
}
export function outlookLink(e: CalendarEvent): string {
  const q = new URLSearchParams({ rru: "addevent", subject: e.name, startdt: e.starts_on, enddt: plusDays(e.ends_on ?? e.starts_on, 1), allday: "true", body: e.url, ...(e.place ? { location: e.place } : {}) });
  return `https://outlook.live.com/calendar/0/deeplink/compose?${q}`;
}
