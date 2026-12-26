// Pure helpers for lesson, stall and service booking (no server or browser imports, unit-tested).

export type BookingKind = "lesson" | "stall" | "service";
export type OpenTime = { dow: number; start: string; end: string };
export type BookingStatus = "requested" | "confirmed" | "declined" | "cancelled";

export const KIND_LABEL: Record<BookingKind, string> = { lesson: "Lesson", stall: "Stall", service: "Service" };
export const ZONES = ["America/Denver", "America/Chicago", "America/New_York", "America/Los_Angeles", "America/Phoenix", "America/Anchorage", "Pacific/Honolulu", "America/Edmonton", "America/Toronto"];
export const zoneName = (z: string): string => (z.split("/")[1] ?? "").replace("_", " ");
export const DAY_SHORT = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
export const STATUS_LABEL: Record<BookingStatus, { label: string; tone: "warn" | "teal" | "neutral" | "danger" }> = {
  requested: { label: "Waiting for a yes", tone: "warn" },
  confirmed: { label: "Booked", tone: "teal" },
  declined: { label: "Not available", tone: "danger" },
  cancelled: { label: "Cancelled", tone: "neutral" },
};

const HHMM = /^([01]\d|2[0-3]):[0-5]\d$/;
const HHMM_END = /^(([01]\d|2[0-3]):[0-5]\d|24:00)$/;

// Form fields "day_<0-6>" (checkbox) + one "start"/"end" pair, or "start_<d>"/"end_<d>" per day, become open times.
export function parseOpenTimes(form: { get(k: string): unknown }): { ok: true; times: OpenTime[] } | { ok: false; error: string } {
  const times: OpenTime[] = [];
  for (let d = 0; d < 7; d++) {
    if (!form.get(`day_${d}`)) continue;
    const start = String(form.get(`start_${d}`) ?? form.get("start") ?? "").trim();
    const end = String(form.get(`end_${d}`) ?? form.get("end") ?? "").trim();
    if (!HHMM.test(start) || !HHMM_END.test(end)) return { ok: false, error: `Pick a start and end time for ${DAY_SHORT[d]}.` };
    if (end <= start) return { ok: false, error: `On ${DAY_SHORT[d]} the end time has to be after the start time.` };
    times.push({ dow: d, start, end });
  }
  if (times.length === 0) return { ok: false, error: "Pick at least one day you're open." };
  return { ok: true, times };
}

export function priceText(cents: number | null | undefined): string | null {
  if (cents == null) return null;
  return cents === 0 ? "Free" : `$${(cents / 100).toLocaleString("en-US", { minimumFractionDigits: cents % 100 ? 2 : 0, maximumFractionDigits: 2 })}`;
}

export function dollarsToCents(s: string): number | null | "bad" {
  const t = s.replace(/[$,\s]/g, "");
  if (!t) return null;
  if (!/^\d{1,6}(\.\d{1,2})?$/.test(t)) return "bad";
  return Math.round(Number(t) * 100);
}

export function lengthText(minutes: number): string {
  if (minutes % 1440 === 0) return minutes === 1440 ? "1 day" : `${minutes / 1440} days`;
  if (minutes < 60) return `${minutes} min`;
  const h = Math.floor(minutes / 60), m = minutes % 60;
  return m ? `${h} hr ${m} min` : h === 1 ? "1 hour" : `${h} hours`;
}

export function whenText(iso: string, tz: string): string {
  return new Date(iso).toLocaleString("en-US", { timeZone: tz, weekday: "short", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });
}
export function dayKey(iso: string, tz: string): string {
  return new Date(iso).toLocaleDateString("en-CA", { timeZone: tz }); // YYYY-MM-DD
}
export function timeText(iso: string, tz: string): string {
  return new Date(iso).toLocaleTimeString("en-US", { timeZone: tz, hour: "numeric", minute: "2-digit" });
}

// Group slots by local day, keeping order.
export function groupByDay<T extends { starts_at: string }>(slots: T[], tz: string): { day: string; label: string; slots: T[] }[] {
  const out: { day: string; label: string; slots: T[] }[] = [];
  for (const s of slots) {
    const day = dayKey(s.starts_at, tz);
    let g = out[out.length - 1];
    if (!g || g.day !== day) {
      const label = new Date(s.starts_at).toLocaleDateString("en-US", { timeZone: tz, weekday: "short", month: "short", day: "numeric" });
      g = { day, label, slots: [] };
      out.push(g);
    }
    g.slots.push(s);
  }
  return out;
}

// One booking as a calendar file with a 1-hour alarm (works in any phone or computer calendar).
export function bookingIcs(b: { id: string; title: string; place: string | null; starts_at: string; ends_at: string; note?: string | null }, now = new Date()): string {
  const stamp = (x: Date | string) => new Date(x).toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
  const esc = (s: string) => s.replace(/\\/g, "\\\\").replace(/[,;]/g, (m) => `\\${m}`).replace(/\r?\n/g, "\\n");
  const lines = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//HorseGPT//Booking//EN", "CALSCALE:GREGORIAN", "BEGIN:VEVENT",
    `UID:booking-${b.id}@horsegpt.com`, `DTSTAMP:${stamp(now)}`, `DTSTART:${stamp(b.starts_at)}`, `DTEND:${stamp(b.ends_at)}`, `SUMMARY:${esc(b.title)}`];
  if (b.place) lines.push(`LOCATION:${esc(b.place)}`);
  if (b.note) lines.push(`DESCRIPTION:${esc(b.note)}`);
  lines.push("BEGIN:VALARM", "ACTION:DISPLAY", `DESCRIPTION:${esc(b.title)}`, "TRIGGER:-PT1H", "END:VALARM", "END:VEVENT", "END:VCALENDAR");
  return lines.join("\r\n") + "\r\n";
}

export function bookingError(message: string): string {
  if (message.includes("HG_TAKEN")) return "Someone just took that time. Pick another one.";
  if (message.includes("HG_DUP")) return "You already asked for this time.";
  if (message.includes("HG_OWN")) return "This is yours, so you can't book it. Share the link with riders instead.";
  if (message.includes("HG_LIMIT")) return "You've hit today's limit. Try again tomorrow.";
  if (message.includes("HG_BAD_TIMES")) return "Check your open times: each day needs a start and a later end.";
  if (message.includes("HG_BAD_TZ")) return "Pick a time zone from the list.";
  if (message.includes("HG_CLOSED")) return "This booking was already closed.";
  if (message.includes("HG_NOT_FOUND")) return "This booking isn't open any more.";
  if (message.includes("HG_NEEDS_ADDRESS")) return "Add the address they should come to.";
  if (message.includes("HG_TOO_LATE")) return "It's too close to the time to move it. Message them instead.";
  return "That didn't save. Check your signal and try again.";
}

// "Every day 8 AM-8 PM" / "Mon, Wed 8 AM-12 PM · Sat 9 AM-1 PM": open times in plain words.
export function hoursText(times: OpenTime[]): string {
  const t12 = (s: string) => { const [h = 0, m] = s.split(":").map(Number); const hh = h % 12 || 12; return `${hh}${m ? `:${String(m).padStart(2, "0")}` : ""} ${h < 12 || h === 24 ? "AM" : "PM"}`; };
  const groups = new Map<string, number[]>();
  for (const t of [...times].sort((a, b) => a.dow - b.dow)) {
    const k = `${t12(t.start)}-${t12(t.end)}`;
    groups.set(k, [...(groups.get(k) ?? []), t.dow]);
  }
  return [...groups].map(([hrs, days]) => {
    const d = days.length === 7 ? "Every day" : days.join() === "1,2,3,4,5" ? "Mon-Fri" : days.join() === "0,6" ? "Weekends" : days.map((x) => DAY_SHORT[x]).join(", ");
    return `${d} ${hrs}`;
  }).join(" · ");
}

// An offer back into form fields, so the owner can edit it. sameHours = every open day has the same hours
// (then the form shows one From/Until pair; otherwise one pair per open day).
export function offerToFields(o: {
  id: string; kind: BookingKind; title: string; place: string | null; details: string | null; minutes: number; capacity: number;
  price_cents: number | null; open_times: OpenTime[]; tz: string; active: boolean;
}): { fields: Record<string, string>; sameHours: boolean } {
  const f: Record<string, string> = {
    id: o.id, kind: o.kind, title: o.title, place: o.place ?? "", details: o.details ?? "", minutes: String(o.minutes),
    capacity: String(o.capacity), price: o.price_cents == null ? "" : String(o.price_cents / 100), tz: o.tz, active: o.active ? "on" : "off",
  };
  const times = o.open_times ?? [];
  const sameHours = times.every((t) => t.start === times[0]?.start && t.end === times[0]?.end);
  for (const t of times) {
    f[`day_${t.dow}`] = "on";
    f[`start_${t.dow}`] = t.start; f[`end_${t.dow}`] = t.end;
  }
  f.start = times[0]?.start ?? "08:00"; f.end = times[0]?.end ?? "17:00";
  return { fields: f, sameHours };
}
