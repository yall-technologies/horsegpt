// Reads a breeding report typed in a spreadsheet: commas or tabs, quoted cells, and headings named loosely.
import { isDay } from "../../../../lib/breeding/dates.ts";
import { METHODS, STATUS_WORDS, type BreedingStatus, type Method } from "../../../../lib/data/breeding-types.ts";
import { mareKey } from "./breeding-report.ts";
import { yearOf } from "./year-of.ts";

export type ImportMare = { line: number; mare: string; registration: string | null; dates: string[]; method: Method | null; status: BreedingStatus; season: number };
export type ImportProblem = { line: number; mare: string; why: string };
export type ReadReport = { mares: ImportMare[]; problems: ImportProblem[]; problem: string | null };

type Field = "mare" | "registration" | "first" | "last" | "date" | "method" | "result";
const HEADINGS: Record<Field, string[]> = {
  mare: ["mare", "marename", "nameofmare", "nameofthemare"],
  registration: ["registration", "registrationnumber", "registrationno", "regno", "regnumber", "reg", "mareregistration", "mareregno", "mareregistrationnumber"],
  first: ["firstdate", "firstbreedingdate", "firstbreeding", "firstbred", "firstcover", "firstcoverdate"],
  last: ["lastdate", "lastbreedingdate", "lastbreeding", "lastbred", "lastcover", "lastcoverdate"],
  date: ["date", "dates", "breedingdate", "breedingdates", "datebred", "bred", "coverdate"],
  method: ["method", "breedingmethod", "type"],
  result: ["result", "outcome", "status"],
};
const RESULTS: Record<string, BreedingStatus> = {
  booked: "booked", bred: "bred", notchecked: "bred", infoal: "in_foal", pregnant: "in_foal", safe: "in_foal", open: "open", notinfoal: "open", notpregnant: "open",
  lost: "lost", foaled: "foaled", livefoal: "foaled", cancelled: "cancelled", canceled: "cancelled",
};
const SHORT_YEAR = 100, CENTURY = 2000, MONTH_DIGITS = 2, NAME_MOST = 120, REG_MOST = 80;
const loose = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, "");

/** Rows of cells, each with the line of the file it started on. */
export function splitRows(text: string): { line: number; cells: string[] }[] {
  const clean = text.replace(/^\uFEFF/, "");
  const sep = clean.slice(0, clean.search(/[\r\n]|$/)).includes("\t") ? "\t" : ",";
  const rows: { line: number; cells: string[] }[] = [];
  let cells: string[] = [], cell = "", quoted = false, line = 1, start = 1;
  const endCell = () => { cells.push(cell.trim()); cell = ""; };
  const endRow = () => { endCell(); if (cells.some(Boolean)) rows.push({ line: start, cells }); cells = []; };
  for (let i = 0; i < clean.length; i++) {
    const c = clean[i];
    if (c === "\n") line++;
    if (quoted) {
      if (c !== '"') cell += c;
      else if (clean[i + 1] === '"') { cell += '"'; i++; }
      else quoted = false;
    } else if (c === '"' && !cell.trim()) { quoted = true; cell = ""; }
    else if (c === sep) endCell();
    else if (c === "\n") { endRow(); start = line; }
    else if (c !== "\r") cell += c;
  }
  endRow();
  return rows;
}

/** 2026-04-02, 4/2/2026 or 4/2/26 as 2026-04-02; null when it isn't a real day. */
export function readDay(value: string): string | null {
  const v = value.trim();
  const us = /^(\d{1,2})[/-](\d{1,2})[/-](\d{2}|\d{4})$/.exec(v);
  if (!us) return isDay(v) ? v : null;
  const [, month = "", day = "", year = ""] = us;
  const full = Number(year) < SHORT_YEAR ? CENTURY + Number(year) : Number(year);
  const out = `${full}-${month.padStart(MONTH_DIGITS, "0")}-${day.padStart(MONTH_DIGITS, "0")}`;
  return isDay(out) ? out : null;
}

const readMethod = (v: string): Method | null => METHODS.find(([key, label]) => loose(v) === loose(key) || loose(v) === loose(label))?.[0] ?? null;
const readResult = (v: string): BreedingStatus | null =>
  RESULTS[loose(v)] ?? (Object.keys(STATUS_WORDS) as BreedingStatus[]).find((k) => loose(STATUS_WORDS[k]) === loose(v)) ?? null;
// The apostrophe our own download adds in front of a formula-like cell comes off again.
const unmark = (v: string) => v.replace(/^'(?=\s*[=+\-@])/, "");

export function parseReport(text: string, opts: { season: number; maxLines: number; today: string }): ReadReport {
  const fail = (problem: string): ReadReport => ({ mares: [], problems: [], problem });
  const [head, ...body] = splitRows(text);
  if (!head) return fail("There is nothing to read. Choose a file or paste the lines.");
  const names = head.cells.map(loose);
  const at = (field: Field) => names.findIndex((n) => HEADINGS[field].includes(n));
  if (at("mare") < 0) return fail("The first line needs headings, with one called Mare.");
  if (!body.length) return fail("There are headings but no mares under them.");
  if (body.length > opts.maxLines) return fail(`That is more than ${opts.maxLines} lines. Split the report and add it in parts.`);

  const mares = new Map<string, ImportMare>();
  const problems: ImportProblem[] = [];
  for (const { line, cells } of body) {
    const get = (field: Field) => unmark(cells[at(field)] ?? "");
    const mare = get("mare").slice(0, NAME_MOST);
    const bad = (why: string) => problems.push({ line, mare: mare || "No name", why });
    if (!mare) { bad("there is no mare name"); continue; }
    const written = (["first", "date", "last"] as const).flatMap((f) => get(f).split(";")).map((d) => d.trim()).filter(Boolean);
    const unread = written.find((d) => !readDay(d));
    if (unread) { bad(`"${unread}" is not a date. Use 2026-04-02 or 4/2/2026.`); continue; }
    const dates = [...new Set(written.map((d) => readDay(d) ?? ""))].sort();
    if (dates.some((d) => d > opts.today)) { bad("a breeding date is in the future"); continue; }
    const method = get("method") ? readMethod(get("method")) : null;
    if (get("method") && !method) { bad(`"${get("method")}" is not a method we know`); continue; }
    const result = get("result") ? readResult(get("result")) : null;
    if (get("result") && !result) { bad(`"${get("result")}" is not a result we know`); continue; }
    const registration = get("registration").slice(0, REG_MOST) || null;
    const season = dates[0] ? yearOf(dates[0]) : opts.season;
    const key = `${season}|${mareKey(mare, registration)}`;
    const seen = mares.get(key);
    const all = [...new Set([...(seen?.dates ?? []), ...dates])].sort();
    const status = result ?? (seen && seen.status !== "booked" ? seen.status : all.length ? "bred" : "booked");
    mares.set(key, { line: seen?.line ?? line, mare, registration, dates: all, method: method ?? seen?.method ?? null, status, season });
  }
  return { mares: [...mares.values()], problems, problem: null };
}

/** True when this season already has her, by registration number or by name. */
export function alreadyHere(m: ImportMare, have: { season_year: number; mare_name: string | null; mare_number: string | null }[]): boolean {
  const same = (a: string | null, b: string | null) => Boolean(a?.trim()) && a?.trim().toLowerCase() === b?.trim().toLowerCase();
  return have.some((h) => h.season_year === m.season && (same(h.mare_number, m.registration) || same(h.mare_name, m.mare)));
}
