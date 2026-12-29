// Barn team extras (pure, no database): hours per person per week, the CSV, week helpers, hand-off notes, what each role sees.
import { addDays, startOfWeek } from "./care-dates.ts";

export type Entry = { userId: string; clockIn: string; clockOut: string | null };
export const hoursOf = (e: Entry, nowMs = Date.now()) => Math.max(0, ((e.clockOut ? Date.parse(e.clockOut) : nowMs) - Date.parse(e.clockIn)) / 3_600_000);
export const round2 = (n: number) => Math.round(n * 100) / 100;
export const hm = (hours: number) => { const m = Math.round(hours * 60); return `${Math.floor(m / 60)}h ${String(m % 60).padStart(2, "0")}m`; };

export type HoursRow = { userId: string; name: string; days: Record<string, number>; total: number };
/** Hours per person for the 7 days from `weekStart` (a Sunday). `dayOf` turns a clock-in time into the barn's local date. */
export function weekHours(entries: Entry[], names: Map<string, string>, weekStart: string, dayOf: (iso: string) => string, nowMs = Date.now()): HoursRow[] {
  const days = Array.from({ length: 7 }, (_, i) => addDays(weekStart, i));
  const by = new Map<string, HoursRow>();
  for (const e of entries) {
    const d = dayOf(e.clockIn);
    if (!days.includes(d)) continue;
    const r = by.get(e.userId) ?? { userId: e.userId, name: names.get(e.userId) ?? "Team member", days: {}, total: 0 };
    r.days[d] = round2((r.days[d] ?? 0) + hoursOf(e, nowMs));
    r.total = round2(r.total + hoursOf(e, nowMs));
    by.set(e.userId, r);
  }
  return [...by.values()].sort((a, b) => a.name.localeCompare(b.name));
}
/** A spreadsheet cell that cannot run as a formula. */
export const csvCell = (v: string | number) => { const s = String(v); const safe = /^[=+\-@\t\r]/.test(s) ? `'${s}` : s; return /[",\n\r]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe; };
export function hoursCsv(rows: HoursRow[], weekStart: string): string {
  const days = Array.from({ length: 7 }, (_, i) => addDays(weekStart, i));
  const lines = [["Person", ...days, "Total hours"].map(csvCell).join(",")];
  for (const r of rows) lines.push([r.name, ...days.map((d) => r.days[d] ?? 0), r.total].map(csvCell).join(","));
  lines.push(["All people", ...days.map((d) => round2(rows.reduce((s, r) => s + (r.days[d] ?? 0), 0))), round2(rows.reduce((s, r) => s + r.total, 0))].map(csvCell).join(","));
  return lines.join("\r\n") + "\r\n";
}
export const weekOf = (ymd: string) => startOfWeek(ymd);

// ---- hand-off notes (saved as barn messages that start with this) ------------------------------
export const HANDOFF_PREFIX = "Hand-off: ";
export const handoffBody = (text: string) => `${HANDOFF_PREFIX}${text.trim()}`.slice(0, 4000);
export const isHandoff = (body: string) => body.startsWith(HANDOFF_PREFIX);
export const handoffText = (body: string) => body.replace(HANDOFF_PREFIX, "");

// ---- shifts are calendar items of kind "shift" ------------------------------------------------
export type Shift = { eventId: string; userIds: string[]; date: string; start: string; end: string | null; title: string };
export const shiftHours = (s: Shift) => (s.end ? Math.max(0, (Number(s.end.slice(0, 2)) * 60 + Number(s.end.slice(3, 5)) - Number(s.start.slice(0, 2)) * 60 - Number(s.start.slice(3, 5))) / 60) : 0);
/** Planned hours per person for the shifts given. */
export function plannedHours(shifts: Shift[]): Map<string, number> {
  const m = new Map<string, number>();
  for (const s of shifts) for (const u of s.userIds) m.set(u, round2((m.get(u) ?? 0) + shiftHours(s)));
  return m;
}

// ---- roles in plain words ---------------------------------------------------------------------
export type RoleView = { role: string; label: string; sees: string; can: string };
export const ROLE_TABLE: RoleView[] = [
  { role: "owner", label: "Owner", sees: "Everything at the barn, including money and the hours report.", can: "Everything. Adds managers and changes any role." },
  { role: "manager", label: "Manager", sees: "The whole barn and the team. Money only if the owner turns it on.", can: "Invites people, assigns chores, plans shifts and sees everyone's hours." },
  { role: "staff", label: "Staff", sees: "The board, rounds, stalls and their own chores and hours.", can: "Ticks off feeding and rounds, claims chores, clocks in and out. Edits only if the owner allows it." },
  { role: "farrier", label: "Farrier", sees: "Only the horses they care for: farrier and hoof care records, stall, handling notes and feed. No vet or health records unless the owner turns them on.", can: "Looks. Adds their own visit notes if allowed." },
  { role: "vet", label: "Vet", sees: "Only the horses they care for: stall, feed, medicine and health notes.", can: "Looks. Adds their own notes if allowed." },
];

/** "Every Monday and Thursday" for a repeating chore. */
export function repeatWords(freq: string, byday: number[] | null, interval = 1): string {
  const N = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
  if (freq === "daily") return interval > 1 ? `Every ${interval} days` : "Every day";
  if (freq === "weekly") {
    if (byday?.length) return `Every ${interval > 1 ? `${interval} weeks on ` : ""}${[...byday].sort().map((d) => N[d]).join(" and ")}`;
    return interval > 1 ? `Every ${interval} weeks` : "Every week";
  }
  const unit = { hourly: "hour", monthly: "month", yearly: "year" }[freq];
  return unit ? `Every ${interval > 1 ? `${interval} ${unit}s` : unit}` : "Does not repeat";
}
