// The stallion breeding report: one line a mare, in a choice of column layouts, printed or saved as CSV.
import { STATUS_WORDS, methodLabel, type BreedingStatus } from "../../../../lib/data/breeding-types.ts";

export type ReportBreeding = { mare_name: string | null; mare_registry_id: string | null; method: string | null; bred_dates: string[]; status: BreedingStatus; booking_state?: string | null };
export type ReportLine = { mare: string; registration: string; method: string; first: string; last: string; times: string; outcome: string };
export type ReportColumn = keyof ReportLine;

export const REPORT_HEADS: Record<ReportColumn, string> = {
  mare: "Mare", registration: "Registration number", method: "Method", first: "First breeding date", last: "Last breeding date", times: "Times bred", outcome: "Outcome",
};
export const REPORT_LAYOUTS = [
  { key: "all", label: "All columns", columns: ["mare", "registration", "method", "first", "last", "times", "outcome"] },
  { key: "dates", label: "Mare and dates", columns: ["mare", "registration", "first", "last"] },
  { key: "result", label: "Mare, dates and result", columns: ["mare", "registration", "first", "last", "outcome"] },
] as const satisfies readonly { key: string; label: string; columns: readonly ReportColumn[] }[];
export type ReportLayout = (typeof REPORT_LAYOUTS)[number];
export const reportLayout = (key: string | null | undefined): ReportLayout => REPORT_LAYOUTS.find((l) => l.key === key) ?? REPORT_LAYOUTS[0];

const BRED_STATUSES = ["bred", "in_foal", "open", "lost", "foaled"];
export const mareKey = (name: string | null, registration: string | null) => (registration?.trim() || name?.trim() || "").toLowerCase();

/** Every mare bred to him, by name. A mare entered twice in one season shows once, with all her dates. */
export function reportLines(breedings: ReportBreeding[]): ReportLine[] {
  const mares = new Map<string, ReportBreeding[]>();
  for (const b of breedings) {
    if (!b.bred_dates.length && !BRED_STATUSES.includes(b.status)) continue;
    const key = mareKey(b.mare_name, b.mare_registry_id);
    mares.set(key, [...(mares.get(key) ?? []), b]);
  }
  return [...mares.values()].map((all) => {
    const dates = [...new Set(all.flatMap((b) => b.bred_dates))].sort();
    const latest = [...all].sort((a, b) => (a.bred_dates.at(-1) ?? "").localeCompare(b.bred_dates.at(-1) ?? "")).at(-1);
    return {
      mare: latest?.mare_name ?? "Mare",
      registration: latest?.mare_registry_id ?? "",
      method: latest?.method ? methodLabel(latest.method) : "",
      first: dates[0] ?? "",
      last: dates.at(-1) ?? "",
      times: dates.length ? String(dates.length) : "",
      outcome: latest ? STATUS_WORDS[latest.status] : "",
    };
  }).sort((a, b) => a.mare.localeCompare(b.mare));
}

/** A spreadsheet runs a cell that starts like a formula, so those get a leading apostrophe. */
export function csvCell(value: string): string {
  const safe = /^\s*[=+\-@]|^[\t\r]/.test(value) ? `'${value}` : value;
  return /[",\r\n]|^\s|\s$/.test(safe) ? `"${safe.replaceAll('"', '""')}"` : safe;
}

export function reportCsv(lines: ReportLine[], layout: ReportLayout): string {
  const rows = [layout.columns.map((c) => REPORT_HEADS[c]), ...lines.map((line) => layout.columns.map((c) => line[c]))];
  return rows.map((r) => r.map(csvCell).join(",")).join("\r\n") + "\r\n";
}
