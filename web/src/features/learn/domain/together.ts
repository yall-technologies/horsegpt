// Pure helpers for learning with other people: seats in words, grouping, dates and the calendar file. No imports on purpose (unit tested).

const ICS_LINE_BYTES = 75;
const MS_PER_MINUTE = 60000;

export function seatsWords(seats: number | null, taken: number): string {
  if (seats === null) return "Room for everyone";
  const left = Math.max(0, seats - taken);
  if (left === 0) return "Every seat is taken";
  return `${left} of ${seats} seat${seats === 1 ? "" : "s"} left`;
}

export type LiveLike = { mine: boolean; seated: boolean; over: boolean; cancelled: boolean };
/** Coming up (mine, seats I hold, open ones) and the past ones I taught or had a seat for. */
export function groupLive<T extends LiveLike>(rows: T[]) {
  const ahead = rows.filter((r) => !r.over);
  return {
    mine: ahead.filter((r) => r.mine),
    seated: ahead.filter((r) => !r.mine && r.seated),
    open: ahead.filter((r) => !r.mine && !r.seated && !r.cancelled),
    past: rows.filter((r) => r.over && (r.mine || r.seated)),
  };
}

/** A plain date such as 2027-01-05, in words. It is read as that day everywhere, with no time zone shift. */
export function dayWords(day: string): string {
  const d = new Date(`${day}T00:00:00Z`);
  return Number.isNaN(d.getTime()) ? day : d.toLocaleDateString("en-US", { timeZone: "UTC", month: "short", day: "numeric", year: "numeric" });
}

/** The value a day and time box wants, in the reader's own time zone. */
export function localInput(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  const two = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}T${two(d.getHours())}:${two(d.getMinutes())}`;
}

/** The first course on a path that still has lessons to do. */
export function nextCourse<T extends { lessons: number; done: number }>(courses: T[]): T | null {
  return courses.find((c) => c.done < c.lessons) ?? null;
}
export const finishedCount = (courses: { lessons: number; done: number }[]) => courses.filter((c) => c.lessons > 0 && c.done >= c.lessons).length;

const FOUND_KINDS = [
  ["course", "Courses"], ["lesson", "Lessons"], ["program", "Programs"], ["pattern", "Patterns"], ["video", "Videos"],
  ["cards", "Cards"], ["path", "Paths"], ["word", "Horse words"], ["how_to", "How-tos"],
] as const;
export function groupFound<T extends { kind: string }>(rows: T[]) {
  return FOUND_KINDS.map(([kind, label]) => ({ kind, label, rows: rows.filter((r) => r.kind === kind) })).filter((g) => g.rows.length > 0);
}

const REPORT_REASONS: Record<string, string> = {
  wrong: "It's wrong", unsafe: "It could hurt a horse or a person", copied: "It's copied from somebody else", minor: "It's about a child's safety",
  harassment: "It's mean or bullying", spam: "It's spam", other: "Something else",
};
export const reasonWords = (code: string) => REPORT_REASONS[code] ?? "Something else";
const REPORT_KINDS: Record<string, string> = {
  course: "Course", video: "Video", pattern: "Pattern", note: "Note", talk: "Question or answer", review: "Review", deck: "Cards", path: "Path", live: "Live lesson", vault: "Vault",
};
export const reportKindWords = (kind: string) => REPORT_KINDS[kind] ?? "Something";

export const icsEscape = (text: string) => text.replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\r\n|\r|\n/g, "\\n");

// Calendar lines longer than 75 bytes carry on to the next line after a space. A letter is never cut in half.
function fold(line: string): string {
  const bytes = new TextEncoder();
  const out: string[] = [];
  let cur = "";
  let size = 0;
  for (const ch of line) {
    const n = bytes.encode(ch).length;
    if (size + n > ICS_LINE_BYTES) { out.push(cur); cur = " "; size = 1; }
    cur += ch;
    size += n;
  }
  out.push(cur);
  return out.join("\r\n");
}
const icsTime = (d: Date) => d.toISOString().replace(/[-:]/g, "").replace(/\.\d+Z$/, "Z");

export type CalendarEvent = { id: string; title: string; startsAt: string; minutes: number; about: string; url?: string | null };
export function icsText(e: CalendarEvent, now: Date = new Date()): string {
  const start = new Date(e.startsAt);
  const lines = [
    "BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//HorseGPT//Learn//EN", "BEGIN:VEVENT",
    `UID:${e.id}@horsegpt-learn`, `DTSTAMP:${icsTime(now)}`, `DTSTART:${icsTime(start)}`, `DTEND:${icsTime(new Date(start.getTime() + e.minutes * MS_PER_MINUTE))}`,
    `SUMMARY:${icsEscape(e.title)}`,
    ...(e.about ? [`DESCRIPTION:${icsEscape(e.about)}`] : []),
    ...(e.url ? [`URL:${e.url.replace(/[\r\n]/g, "")}`] : []),
    "END:VEVENT", "END:VCALENDAR",
  ];
  return lines.map(fold).join("\r\n") + "\r\n";
}
