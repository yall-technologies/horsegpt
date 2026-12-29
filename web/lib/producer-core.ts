import { need } from "../src/core/data/need.ts";
// Pure helpers for the organizer (producer) screens. Safe on the client and the server.

export const EVENT_KINDS = [
  ["show", "Horse show"], ["rodeo", "Rodeo"], ["jackpot", "Jackpot"], ["futurity", "Futurity"], ["race", "Race"],
  ["clinic", "Clinic"], ["series", "Series"], ["sale", "Sale"], ["other", "Other"],
] as const;
export type EventKind = (typeof EVENT_KINDS)[number][0];

export const CLASS_KINDS = [
  ["4d", "4D barrels"], ["5d", "5D barrels"], ["3d", "3D barrels"], ["2d", "2D barrels"], ["open", "Open"], ["jackpot", "Jackpot"],
  ["youth", "Youth"], ["senior", "Senior"], ["roping", "Roping"], ["rodeo", "Rodeo event"], ["futurity", "Futurity"],
  ["derby", "Derby"], ["race", "Race"], ["clinic", "Clinic"], ["other", "Other"],
] as const;
export type ClassKind = (typeof CLASS_KINDS)[number][0];

export const EXTRA_KINDS = [["stall", "Stall"], ["rv", "RV spot"], ["shavings", "Shavings"], ["sidepot", "Sidepot"], ["office_fee", "Office fee"], ["other", "Other"]] as const;
export const STAFF_ROLES = [["secretary", "Secretary (runs the office)"], ["scorer", "Scorer / timer"], ["gate", "Gate (check-in)"], ["announcer", "Announcer"], ["volunteer_lead", "Volunteer lead"]] as const;
export const LEDGER_KINDS = [["cash_in", "Cash taken"], ["check_in", "Check taken"], ["card_external", "Card (own reader)"], ["payout", "Payout"], ["refund", "Refund"], ["expense", "Expense"], ["correction", "Correction"], ["other", "Other"]] as const;
export const ARENA_STATUS = [["on_time", "Running on time"], ["running_late", "Running late"], ["drag", "Dragging the arena"], ["break", "On a break"], ["done", "Done for the day"]] as const;
export const NO_TIME = [["NT", "No time"], ["DQ", "Disqualified"], ["SCR", "Scratched"], ["NS", "No show"], ["RT", "Re-run"], ["OT", "Over time"]] as const;
export const NO_TIME_CODES: readonly string[] = ["NT", "DQ", "SCR", "NS", "RT", "OT", "NP", "OTHER"];
export const SANCTION_STATUS = [["draft", "Getting ready"], ["submitted", "Sent"], ["approved", "Approved"], ["rejected", "Turned down"]] as const;

export const label = <T extends readonly (readonly [string, string])[]>(list: T, key: string | null | undefined) =>
  list.find(([k]) => k === key)?.[1] ?? key ?? "";

/** Number of divisions a class kind implies (4D -> 4). */
export function divisionsFor(kind: string): number {
  const m = /^(\d)d$/.exec(kind);
  return m ? Number(m[1]) : 1;
}

export function money(cents: number | string | null | undefined): string {
  const n = Number(cents ?? 0) / 100;
  return n.toLocaleString("en-US", { style: "currency", currency: "USD", minimumFractionDigits: n % 1 ? 2 : 0, maximumFractionDigits: 2 });
}

/** "$1,250.50" / "1250.5" -> 125050 cents. Empty -> 0. Bad -> null. */
export function parseMoney(s: unknown): number | null {
  const t = String(s ?? "").replace(/[$,\s]/g, "");
  if (!t) return 0;
  if (!/^-?\d+(\.\d{0,2})?$/.test(t)) return null;
  return Math.round(Number(t) * 100);
}

export function parsePct(s: unknown, fallback: number | null = null): number | null {
  const t = String(s ?? "").replace(/[%\s]/g, "");
  if (!t) return fallback;
  const n = Number(t);
  return Number.isFinite(n) && n >= 0 && n <= 100 ? n : null;
}

// Default share of the purse per division (1D first) and per place. Organizers can change them per class.
const DIV_SPLITS: Record<number, number[]> = {
  1: [100], 2: [60, 40], 3: [50, 30, 20], 4: [35, 30, 20, 15], 5: [30, 25, 20, 15, 10], 6: [28, 22, 18, 14, 10, 8],
};
export function defaultDivisionSplit(n: number): number[] {
  return need(DIV_SPLITS[Math.max(1, Math.min(6, n))], "DIV_SPLITS[Math.max(1, Math.min(6, n))]");
}
const PLACE_PCTS: Record<number, number[]> = {
  1: [100], 2: [60, 40], 3: [50, 30, 20], 4: [40, 30, 20, 10], 5: [30, 25, 20, 15, 10], 6: [25, 20, 18, 15, 12, 10],
};
/** Percent of a division's purse for each paid place (sums to 100). */
export function defaultPlacePcts(places: number): number[] {
  const n = Math.max(1, Math.min(50, Math.round(places)));
  if (PLACE_PCTS[n]) return PLACE_PCTS[n];
  const total = (n * (n + 1)) / 2;
  const out = Array.from({ length: n }, (_, i) => Math.round(((n - i) / total) * 10000) / 100);
  out[0] = Math.round(((out[0] ?? 0) + 100 - out.reduce((a, b) => a + b, 0)) * 100) / 100;
  return out;
}

/** "40, 30, 20, 10" -> [40,30,20,10] when it sums to 100 (within a cent). */
export function parsePctList(s: unknown, count?: number): number[] | null {
  const parts = String(s ?? "").split(/[,\s/]+/).filter(Boolean).map(Number);
  if (!parts.length || parts.some((n) => !Number.isFinite(n) || n < 0 || n > 100)) return null;
  if (count && parts.length !== count) return null;
  return Math.abs(parts.reduce((a, b) => a + b, 0) - 100) < 0.05 ? parts : null;
}

/** Split a purse across divisions, cents that round off go to 1D. */
export function splitCents(total: number, pcts: number[]): number[] {
  const out = pcts.map((p) => Math.floor((total * p) / 100));
  out[0] = (out[0] ?? 0) + (total - out.reduce((a, b) => a + b, 0));
  return out;
}

/** Times typed or exported by a timer: "15.234", "15,234", "0:15.234". */
export function parseTime(s: unknown): number | null {
  const t = String(s ?? "").trim().replace(",", ".");
  let m = /^(\d{1,3})(\.\d{1,3})?$/.exec(t);
  if (m) return Number(t);
  m = /^(\d{1,2}):(\d{1,2}(?:\.\d{1,3})?)$/.exec(t);
  if (m) return Number(m[1]) * 60 + Number(m[2]);
  return null;
}

export const fmtTime = (n: number | string | null | undefined) => (n == null ? "" : Number(n).toFixed(3));

export type ImportedTime = { key: number; time: number | null; code: string | null };

/**
 * Reads a timer's CSV or text export. One run per line: a draw number (or back number when the header says
 * "back") and a time or a no-time code. Extra columns are ignored. Returns which number it matched on.
 */
export function parseTimerExport(text: string): { by: "draw" | "back"; rows: ImportedTime[]; skipped: number } {
  const lines = text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  let by: "draw" | "back" = "draw";
  let keyCol = 0;
  let timeCol = 1;
  const rows: ImportedTime[] = [];
  let skipped = 0;
  lines.forEach((line, i) => {
    const cells = line.split(/[,;\t]|\s+/).map((c) => c.trim().replace(/^"|"$/g, "")).filter((c) => c !== "");
    if (i === 0 && cells.some((c) => /[a-z]{3,}/i.test(c) && !NO_TIME_CODES.includes(c.toUpperCase()))) {
      const low = cells.map((c) => c.toLowerCase());
      const back = low.findIndex((c) => /back|bib|number|no\.?$/.test(c) && !/draw|order|pos/.test(c));
      const draw = low.findIndex((c) => /draw|order|pos|run|go/.test(c));
      const time = low.findIndex((c) => /time|score|result/.test(c));
      if (draw >= 0) { keyCol = draw; by = "draw"; } else if (back >= 0) { keyCol = back; by = "back"; }
      if (time >= 0) timeCol = time;
      return;
    }
    const key = Number(String(cells[keyCol] ?? "").replace(/^#/, ""));
    const raw = String(cells[timeCol] ?? "").toUpperCase();
    const code = NO_TIME_CODES.includes(raw) ? raw : null;
    const time = code ? null : parseTime(raw);
    if (!Number.isInteger(key) || key < 1 || (time == null && !code)) { skipped++; return; }
    rows.push({ key, time, code });
  });
  return { by, rows, skipped };
}

/** Short code printed on an entry and its QR: first 8 letters of the entry id. */
export const entryCode = (id: string) => id.replace(/-/g, "").slice(0, 8).toUpperCase();

/** Pulls an entry id or code out of a scanned QR (a link, a raw id, or a short code). */
export function codeFromScan(raw: string): string {
  const t = raw.trim();
  const id = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i.exec(t);
  if (id) return entryCode(id[0]);
  return t.replace(/^#/, "").toUpperCase();
}

export function slugify(name: string): string {
  const base = name.toLowerCase().normalize("NFKD").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 70) || "event";
  return base.replace(/-+$/, "");
}

export const STATUS_WORDS: Record<string, string> = {
  draft: "Draft (only you see it)", published: "Published", live: "Live now", results_in: "Results in", final: "Final", cancelled: "Cancelled",
};
export const CLASS_STATUS: Record<string, string> = {
  open: "Taking entries", closed: "Entries closed", drawn: "Drawn", running: "Running", results_in: "Results in", final: "Final",
};
export const ENTRY_STATUS: Record<string, string> = {
  pending: "Waiting on office", entered: "Entered", paid: "Paid", checked_in: "Checked in", scratched: "Scratched", cancelled: "Cancelled",
};

/** Moved back by the office, a run keeps its old check-in time, so only its status says whether it is checked in now. */
export const checkedIn = (e: { status: string }) => e.status === "checked_in";
/** The horses behind these runs, each once however many classes it runs in. */
export function horsesOf(entries: { horse_name: string | null; rider_name: string | null }[]): { key: string; horse: string; rider: string }[] {
  const seen = new Map(entries.map((e) => {
    const [horse, rider] = [e.horse_name?.trim() || "Horse not named", e.rider_name?.trim() || "Rider not named"];
    const key = `${horse}|${rider}`;
    return [key, { key, horse, rider }];
  }));
  return [...seen.values()].sort((a, b) => a.horse.localeCompare(b.horse));
}

/** A stored moment as the value of a datetime-local input, in the event's time zone. */
export function localInput(iso: string | null | undefined, tz: string): string {
  if (!iso) return "";
  const p = new Intl.DateTimeFormat("en-CA", { timeZone: tz, hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit" }).formatToParts(new Date(iso));
  const g = (t: string) => p.find((x) => x.type === t)?.value ?? "00";
  return `${g("year")}-${g("month")}-${g("day")}T${g("hour") === "24" ? "00" : g("hour")}:${g("minute")}`;
}

/** "Sat, Dec 20, 8:00 AM" in the event's time zone. */
export function whenIn(iso: string | null | undefined, tz: string, withDay = true): string {
  if (!iso) return "";
  return new Intl.DateTimeFormat("en-US", { timeZone: tz, ...(withDay ? { weekday: "short", month: "short", day: "numeric" } : {}), hour: "numeric", minute: "2-digit" }).format(new Date(iso));
}

export function eventDates(a: string | null, b: string | null): string {
  const f = (x: string) => new Date(`${x}T12:00:00Z`).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" });
  return a ? (b && b !== a ? `${f(a)} to ${f(b)}` : f(a)) : "Dates not set";
}
