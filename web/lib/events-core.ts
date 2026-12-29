// Events: the pure part (no server imports), shared by the finder, the event page, the gate pass and tests.
import { addDays, addMonths } from "./care-dates.ts";

export const EVENT_KINDS = ["show", "rodeo", "race", "jackpot", "futurity", "clinic", "sale", "series", "other"] as const;
export type EventKind = (typeof EVENT_KINDS)[number];
export const KIND_LABEL: Record<EventKind, string> = {
  show: "Horse show", rodeo: "Rodeo", race: "Race", jackpot: "Jackpot", futurity: "Futurity", clinic: "Clinic", sale: "Sale", series: "Series", other: "Other",
};
export const isKind = (s: unknown): s is EventKind => typeof s === "string" && (EVENT_KINDS as readonly string[]).includes(s);

/** "$1,250" or "$12.50" from cents. */
export function money(cents: number | string | null | undefined): string {
  const n = Number(cents ?? 0) / 100;
  return n.toLocaleString("en-US", { style: "currency", currency: "USD", minimumFractionDigits: Number.isInteger(n) ? 0 : 2, maximumFractionDigits: 2 });
}

const F = (o: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat("en-US", { timeZone: "UTC", ...o });
const d = (ymd: string) => new Date(`${ymd}T12:00:00Z`);
/** "Jan 9 to 11, 2027", "Jan 9, 2027" or "Dec 30, 2026 to Jan 2, 2027". */
export function dateRange(a: string | null, b: string | null): string {
  if (!a) return "Dates not posted";
  if (!b || b === a) return F({ month: "short", day: "numeric", year: "numeric" }).format(d(a));
  if (a.slice(0, 4) !== b.slice(0, 4)) return `${F({ month: "short", day: "numeric", year: "numeric" }).format(d(a))} to ${F({ month: "short", day: "numeric", year: "numeric" }).format(d(b))}`;
  if (a.slice(0, 7) === b.slice(0, 7)) return `${F({ month: "short", day: "numeric" }).format(d(a))} to ${F({ day: "numeric" }).format(d(b))}, ${a.slice(0, 4)}`;
  return `${F({ month: "short", day: "numeric" }).format(d(a))} to ${F({ month: "short", day: "numeric", year: "numeric" }).format(d(b))}`;
}

/** "Sat, Jan 9, 7:30 AM" in a time zone. */
export function when(at: string | null, tz: string): string {
  if (!at) return "Time not set";
  return new Intl.DateTimeFormat("en-US", { timeZone: tz, weekday: "short", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }).format(new Date(at));
}
export function clock(at: string, tz: string): string {
  return new Intl.DateTimeFormat("en-US", { timeZone: tz, hour: "numeric", minute: "2-digit" }).format(new Date(at));
}

/** The status tag event_search returns ('live_now', 'closes_in_3d', 'upcoming'...) in plain words. */
export function statusWords(tag: string | null | undefined): { label: string; tone: "ok" | "warn" | "neutral" | "teal" | "danger" } {
  if (!tag) return { label: "Upcoming", tone: "neutral" };
  const m = /^closes_in_(\d+)d$/.exec(tag);
  if (m) return { label: m[1] === "1" ? "Entries close within a day" : `Entries close in ${m[1]} days`, tone: "warn" };
  switch (tag) {
    case "live_now": return { label: "Live now", tone: "teal" };
    case "cancelled": return { label: "Cancelled", tone: "danger" };
    case "final": return { label: "Final results", tone: "ok" };
    case "results_in": return { label: "Results in", tone: "ok" };
    case "past": return { label: "Over", tone: "neutral" };
    default: return { label: "Upcoming", tone: "neutral" };
  }
}

export const ENTRY_STATUS: Record<string, string> = {
  pending: "Sent, waiting for the office", entered: "Entered", paid: "Paid", checked_in: "Checked in", scratched: "Scratched", cancelled: "Cancelled",
};
export const canScratch = (status: string) => status === "pending" || status === "entered" || status === "paid";

export const ARENA_STATUS: Record<string, string> = {
  on_time: "Running on time", running_late: "Running late", drag: "Dragging the arena", break: "On a break", done: "Done for the day",
  up_next: "Up next", message: "Note from the office", results_posted: "Results posted",
};

export const EXTRA_LABEL: Record<string, string> = { stall: "Stall", rv: "RV spot", shavings: "Shavings", sidepot: "Sidepot", office_fee: "Office fee", other: "Extra" };

/** "Dolly (SMART LITTLE DOLLY)", or just the name when there is no barn name. */
export const horseLabel = (h: { name: string; barn_name: string | null }) => (h.barn_name && h.barn_name !== h.name ? `${h.barn_name} (${h.name})` : h.name);

// ---------- Distance ----------
export const kmToMi = (km: number) => km * 0.621371;
export const miToKm = (mi: number) => mi / 0.621371;
export function osmLink(lat: number, lng: number): string {
  return `https://www.openstreetmap.org/?mlat=${lat.toFixed(5)}&mlon=${lng.toFixed(5)}#map=13/${lat.toFixed(5)}/${lng.toFixed(5)}`;
}

// ---------- Health papers at the gate ----------
// Coggins: good for 12 months from the test unless the paper gives its own expiry. Health certificate (CVI): 30 days.
export type PaperKind = "coggins" | "health_certificate";
export const PAPER_LABEL: Record<PaperKind, string> = { coggins: "Coggins test", health_certificate: "Health certificate (CVI)" };
/** answer: what a Coggins says (@features/uploads-documents cogginsAnswer). Left out for a health certificate. */
export type PaperRecord = { kind: string; occurredOn: string; expiresOn: string | null; answer?: "negative" | "positive" | "none" };
export type PaperCheck = { kind: PaperKind; state: "valid" | "expires_before" | "missing" | "positive" | "no_result"; testedOn: string | null; goodThrough: string | null };

export function paperGoodThrough(r: PaperRecord): string {
  if (r.expiresOn) return r.expiresOn;
  return r.kind === "coggins" ? addDays(addMonths(r.occurredOn, 12), -1) : addDays(r.occurredOn, 29);
}

/** Checks the newest Coggins and CVI against the event's last day. Only a Coggins with a negative answer is ever valid. */
export function checkPapers(records: PaperRecord[], eventStart: string, eventEnd: string | null): PaperCheck[] {
  const last = eventEnd ?? eventStart;
  return (["coggins", "health_certificate"] as PaperKind[]).map((kind) => {
    const mine = records.filter((r) => r.kind === kind && r.occurredOn <= last).sort((a, b) => b.occurredOn.localeCompare(a.occurredOn));
    const r = mine[0];
    if (!r) return { kind, state: "missing", testedOn: null, goodThrough: null };
    const through = paperGoodThrough(r);
    if (kind === "coggins" && r.answer === "positive") return { kind, state: "positive", testedOn: r.occurredOn, goodThrough: null };
    if (kind === "coggins" && through >= last && r.answer !== "negative") return { kind, state: "no_result", testedOn: r.occurredOn, goodThrough: null };
    return { kind, state: through >= last ? "valid" : "expires_before", testedOn: r.occurredOn, goodThrough: through };
  });
}

// ---------- Gate pass (check-in) ----------
// The QR holds "HGENTRY:<entry id>". The short code is the first 8 characters of the entry id, upper case, so the
// gate can also type it. The show office side (producer screens) reads either with parseCheckin.
export const checkinPayload = (entryId: string) => `HGENTRY:${entryId}`;
export const checkinCode = (entryId: string) => entryId.replace(/-/g, "").slice(0, 8).toUpperCase();
export function parseCheckin(text: string): { entryId: string } | { codePrefix: string } | null {
  const t = text.trim();
  const m = /^HGENTRY:([0-9a-f-]{36})$/i.exec(t);
  if (m) return { entryId: (m[1] ?? "").toLowerCase() };
  const c = /^[0-9A-F]{8}$/i.exec(t.replace(/[\s-]/g, ""));
  return c ? { codePrefix: c[0].toLowerCase() } : null;
}

// ---------- Slugs ----------
export function slugify(name: string, suffix: string): string {
  const base = name.toLowerCase().normalize("NFKD").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 70).replace(/-+$/, "");
  return `${base || "event"}-${suffix.toLowerCase().replace(/[^a-z0-9]/g, "").slice(0, 8)}`.replace(/^-/, "");
}

// ---------- Show-day plan ----------
export const STEP_LABEL: Record<string, string> = { feed: "Feed", haul: "Leave to haul", tack_up: "Tack up", warm_up: "Warm up", run: "Your run" };
export type PlanStep = { step: string; at: string };

/** One .ics file with a reminder for each step (works with any phone or computer calendar). */
export function planIcs(opts: { id: string; title: string; venue: string | null; steps: PlanStep[]; now?: Date }): string {
  const stamp = (x: Date | string) => new Date(x).toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
  const esc = (s: string) => s.replace(/\\/g, "\\\\").replace(/[,;]/g, (m) => `\\${m}`).replace(/\n/g, "\\n");
  const lines = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//HorseGPT//Show day plan//EN", "CALSCALE:GREGORIAN"];
  for (const s of opts.steps) {
    const start = new Date(s.at);
    const end = new Date(start.getTime() + 15 * 60_000);
    lines.push("BEGIN:VEVENT", `UID:${opts.id}-${s.step}@horsegpt.com`, `DTSTAMP:${stamp(opts.now ?? new Date())}`, `DTSTART:${stamp(start)}`, `DTEND:${stamp(end)}`,
      `SUMMARY:${esc(`${STEP_LABEL[s.step] ?? s.step}: ${opts.title}`)}`);
    if (opts.venue) lines.push(`LOCATION:${esc(opts.venue)}`);
    lines.push("BEGIN:VALARM", "ACTION:DISPLAY", `DESCRIPTION:${esc(STEP_LABEL[s.step] ?? s.step)}`, "TRIGGER:-PT10M", "END:VALARM", "END:VEVENT");
  }
  lines.push("END:VCALENDAR");
  return lines.join("\r\n") + "\r\n";
}
