import { need } from "../src/core/data/need.ts";
// Results sheets (CSV) for "Add results": read the file, guess which column is which, let the member
// fix the guesses, then turn each row into a result with plain-words problems. Pure, so it runs in the
// browser and in unit tests. Excel files: save as CSV first (the screen says so).

export type CsvTable = { headers: string[]; rows: string[][]; delimiter: string; lines?: number[] }; // lines: sheet line of each row

export const CSV_MAX_ROWS = 2000;

// Reads CSV text: quoted fields, "" inside quotes, CRLF or LF, a leading BOM, and comma, semicolon or tab.
export function parseCsv(text: string): CsvTable {
  const src = text.replace(/^﻿/, "");
  const firstLine = src.split(/\r?\n/, 1)[0] ?? "";
  const best = need([",", ";", "\t"].map((d) => ({ d, n: countOutsideQuotes(firstLine, d) })).sort((a, b) => b.n - a.n)[0], "[\",\", \";\", \"\\t\"].map((d) => ({ d, n: countOutsideQuotes(firstLine, d) })).sort((a, b) => b.n - a.n)[0]");
  const delimiter = best.n > 0 ? best.d : ",";
  const out: string[][] = [];
  const starts: number[] = [];
  let line = 1, start = 1;
  let row: string[] = [];
  let field = "";
  let quoted = false;
  for (let i = 0; i < src.length; i++) {
    const c = src[i];
    if (quoted) {
      if (c === '"' && src[i + 1] === '"') { field += '"'; i++; }
      else if (c === '"') quoted = false;
      else { if (c === "\n") line++; field += c; }
      continue;
    }
    if (c === '"' && field.trim() === "") { quoted = true; field = ""; continue; }
    if (c === delimiter) { row.push(field.trim()); field = ""; continue; }
    if (c === "\n" || c === "\r") {
      if (c === "\r" && src[i + 1] === "\n") i++;
      row.push(field.trim());
      out.push(row);
      starts.push(start);
      row = []; field = "";
      start = ++line;
      continue;
    }
    field += c;
  }
  if (field !== "" || row.length) { row.push(field.trim()); out.push(row); starts.push(start); }
  const keep = out.map((r, i) => ({ r, at: starts[i] })).filter((x) => x.r.some((c) => c !== ""));
  const headers = (keep[0]?.r ?? []).map((h, i) => h || `Column ${i + 1}`);
  const width = headers.length;
  const body = keep.slice(1, CSV_MAX_ROWS + 1);
  const rows = body.map(({ r }) => Array.from({ length: Math.max(width, r.length) }, (_, i) => r[i] ?? ""));
  return { headers, rows, delimiter, lines: body.map((x) => x.at ?? 0) };
}

function countOutsideQuotes(line: string, d: string) {
  let n = 0, q = false;
  for (const c of line) { if (c === '"') q = !q; else if (c === d && !q) n++; }
  return n;
}

// ---------- Columns ----------

export type ResultField = "horse" | "rider" | "owner" | "place" | "time" | "money" | "class" | "division" | "date" | "event" | "sire" | "dam" | "reg_no";

export const RESULT_FIELDS: { key: ResultField; label: string; required?: boolean; words: string[] }[] = [
  { key: "horse", label: "Horse", required: true, words: ["horse", "horse name", "horsename", "registered name", "animal"] },
  { key: "rider", label: "Rider", words: ["rider", "rider name", "contestant", "exhibitor", "jockey", "name"] },
  { key: "owner", label: "Owner", words: ["owner", "owner name", "owned by"] },
  { key: "place", label: "Placing", words: ["place", "placing", "plc", "pl", "rank", "position", "pos"] },
  { key: "time", label: "Time", words: ["time", "run time", "score", "time/score", "secs", "seconds"] },
  { key: "money", label: "Money", words: ["money", "earnings", "payout", "paid", "won", "amount", "check", "prize", "winnings", "$"] },
  { key: "class", label: "Class", words: ["class", "event class", "race", "class name", "category"] },
  { key: "division", label: "Division", words: ["division", "div", "d", "split"] },
  { key: "date", label: "Date", words: ["date", "run date", "event date", "day"] },
  { key: "event", label: "Event", words: ["event", "event name", "show", "rodeo", "race name", "competition"] },
  { key: "sire", label: "Sire", words: ["sire", "sire name", "stallion"] },
  { key: "dam", label: "Dam", words: ["dam", "dam name", "mare"] },
  { key: "reg_no", label: "Registration number", words: ["reg", "reg no", "reg #", "reg number", "registration", "registration number", "aqha", "aqha #", "papers"] },
];

export type Mapping = Partial<Record<ResultField, number>>; // field -> column index

const norm = (s: string) => s.toLowerCase().replace(/[._\-]+/g, " ").replace(/\s+/g, " ").replace(/[^a-z0-9 #$]/g, "").trim();

// Best guess for each field from the header words. Each column is used once; exact words win over partial.
export function guessMapping(headers: string[]): Mapping {
  const map: Mapping = {};
  const used = new Set<number>();
  const hs = headers.map(norm);
  for (const pass of ["exact", "partial"] as const) {
    for (const f of RESULT_FIELDS) {
      if (map[f.key] != null) continue;
      const i = hs.findIndex((h, idx) => !used.has(idx) && (pass === "exact"
        ? f.words.includes(h)
        : f.words.some((w) => w.length > 2 && (h.startsWith(w + " ") || h.endsWith(" " + w)))));
      if (i >= 0) { map[f.key] = i; used.add(i); }
    }
  }
  return map;
}

// ---------- Values ----------

export function parseMoney(s: string): number | null {
  const t = s.replace(/[\s$,]/g, "").replace(/^\((.*)\)$/, "-$1");
  if (!t || t === "-") return null;
  if (!/^-?\d+(\.\d{1,2})?$/.test(t)) return NaN;
  return Number(t);
}

// "1", "1st", "T-2", "2T", "3rd (tie)" -> { place, tie }. Blank -> null place. "NT"/"DQ" -> null with a note.
export function parsePlace(s: string): { place: number | null; tie: boolean; note: string | null } | null {
  const t = s.trim().toUpperCase();
  if (!t) return { place: null, tie: false, note: null };
  if (/^(NT|NO TIME|DQ|SCR|SCRATCH|NP|DNF|-+)$/.test(t)) return { place: null, tie: false, note: t };
  const m = /^(T-?)?\s*(\d{1,4})\s*(ST|ND|RD|TH)?\s*(T|\(TIE\)|TIE)?$/.exec(t);
  if (!m) return null;
  return { place: Number(m[2]), tie: Boolean(m[1] || m[4]), note: null };
}

// Keeps a time exactly as printed ("15.234"). "NT" and "no time" are fine (no time); anything else odd is a problem.
export function parseTime(s: string): { time: string | null; ok: boolean } {
  const t = s.trim();
  if (!t) return { time: null, ok: true };
  if (/^(NT|no time|DQ|SCR|\d+(\.\d{1,3})?)$/i.test(t)) return { time: /^\d/.test(t) ? t : t.toUpperCase(), ok: true };
  return { time: t, ok: false };
}

// "2026-03-14", "3/14/2026", "03/14/26", "14-Mar-2026", "Mar 14, 2026" -> "2026-03-14"; null when unreadable.
export function parseDate(s: string): string | null {
  const t = s.trim();
  if (!t) return null;
  let m = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(t);
  if (m) return ymd(+(m[1] ?? ""), +(m[2] ?? ""), +(m[3] ?? ""));
  m = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{2}|\d{4})$/.exec(t);
  if (m) { const y = (m[3] ?? "").length === 2 ? 2000 + +(m[3] ?? "") : +(m[3] ?? ""); return ymd(y > new Date().getUTCFullYear() + 1 ? y - 100 : y, +(m[1] ?? ""), +(m[2] ?? "")); }
  const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];
  m = /^(\d{1,2})[\s-]([a-z]{3})[a-z]*[\s-,]+(\d{4})$/i.exec(t);
  if (m) { const mo = MONTHS.indexOf((m[2] ?? "").toLowerCase()) + 1; return mo ? ymd(+(m[3] ?? ""), mo, +(m[1] ?? "")) : null; }
  m = /^([a-z]{3})[a-z]*\.?\s+(\d{1,2}),?\s+(\d{4})$/i.exec(t);
  if (m) { const mo = MONTHS.indexOf((m[1] ?? "").toLowerCase()) + 1; return mo ? ymd(+(m[3] ?? ""), mo, +(m[2] ?? "")) : null; }
  return null;
}
function ymd(y: number, m: number, d: number) {
  if (m < 1 || m > 12 || d < 1 || d > 31 || y < 1900) return null;
  const dt = new Date(Date.UTC(y, m - 1, d));
  if (dt.getUTCMonth() !== m - 1) return null;
  return dt.toISOString().slice(0, 10);
}

// ---------- Rows ----------

export type ResultDraft = {
  line: number; horse: string; rider: string | null; owner: string | null; place: number | null; tie: boolean; time: string | null;
  money: number | null; className: string | null; division: string | null; date: string | null; event: string | null;
  sire: string | null; dam: string | null; regNo: string | null;
};
export type RowProblem = { line: number; field: ResultField; message: string };
export type Mapped = { rows: ResultDraft[]; problems: RowProblem[]; skipped: number[] };

// Turns sheet rows into results using the mapping. Event and date can come from the form when the sheet
// has no column for them (most producer sheets are one event). Line numbers match the sheet (header = 1).
export function mapRows(table: CsvTable, mapping: Mapping, defaults: { event?: string | null; date?: string | null } = {}): Mapped {
  const rows: ResultDraft[] = [];
  const problems: RowProblem[] = [];
  const skipped: number[] = [];
  const cell = (r: string[], f: ResultField) => (mapping[f] != null ? (r[mapping[f]!] ?? "").trim() : "");
  const defDate = defaults.date ? parseDate(defaults.date) : null;
  table.rows.forEach((r, i) => {
    const line = table.lines?.[i] ?? i + 2;
    const horse = cell(r, "horse");
    if (!horse) {
      if (r.some((c) => c.trim())) skipped.push(line);
      return;
    }
    const bad = (field: ResultField, message: string) => problems.push({ line, field, message });
    const p = parsePlace(cell(r, "place"));
    if (!p) bad("place", `"${cell(r, "place")}" isn't a placing`);
    const tm = parseTime(cell(r, "time"));
    if (!tm.ok) bad("time", `"${cell(r, "time")}" isn't a time`);
    const moneyRaw = cell(r, "money");
    const money = parseMoney(moneyRaw);
    if (money != null && (Number.isNaN(money) || money < 0)) bad("money", `"${moneyRaw}" isn't an amount`);
    const dateRaw = cell(r, "date");
    const date = dateRaw ? parseDate(dateRaw) : defDate;
    if (dateRaw && !date) bad("date", `"${dateRaw}" isn't a date`);
    const event = cell(r, "event") || defaults.event?.trim() || null;
    if (!event) bad("event", "No event name");
    if (!date) bad("date", "No date");
    rows.push({
      line, horse: horse.toUpperCase(), rider: cell(r, "rider") || null, owner: cell(r, "owner") || null,
      place: p?.place ?? null, tie: p?.tie ?? false, time: tm.time, money: money == null || Number.isNaN(money) ? null : money,
      className: cell(r, "class") || null, division: cell(r, "division") || null, date, event,
      sire: cell(r, "sire").toUpperCase() || null, dam: cell(r, "dam").toUpperCase() || null, regNo: cell(r, "reg_no") || null,
    });
  });
  return { rows, problems, skipped };
}

// Same horse, class, date and placing twice in one sheet: probably pasted twice.
export function duplicateLines(rows: ResultDraft[]): number[] {
  const seen = new Map<string, number>();
  const dups: number[] = [];
  for (const r of rows) {
    const k = [r.horse, r.rider ?? "", r.className ?? "", r.division ?? "", r.date ?? "", r.place ?? "", r.time ?? ""].join("|");
    if (seen.has(k)) dups.push(r.line); else seen.set(k, r.line);
  }
  return dups;
}

export function sheetTotals(rows: ResultDraft[]) {
  const money = rows.reduce((t, r) => t + (r.money ?? 0), 0);
  return { rows: rows.length, horses: new Set(rows.map((r) => r.horse)).size, money: Math.round(money * 100) / 100, paid: rows.filter((r) => (r.money ?? 0) > 0).length };
}
