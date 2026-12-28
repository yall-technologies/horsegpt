import { TEXT, WIDE } from "../config/limits.ts";
import { keyFor } from "./words.ts";

// Reading a list of animals from a CSV file, pasted lines or a tally sheet, and saying what is wrong with a line.
export const SHEET_FIELDS = ["tag", "name", "kind", "sex", "use", "breed", "color", "born", "weight", "official_id", "notes", "sire", "dam"] as const;
export type SheetField = (typeof SHEET_FIELDS)[number];
export type SheetRecord = Partial<Record<SheetField, string>>;
export const COLOR_MAX = 40;
export const OFFICIAL = { min: 3, max: 40 } as const;
export const BORN_FROM = "1990-01-01";
export const BORN_TO = "2100-01-01";
/** A photo is made smaller on the phone to fit under this before it is sent. */
export const PHOTO_MAX_BYTES = 900_000;

export type StockRow = {
  tag: string; kind: string; kind_other: string | null; use_for: string | null; use_other: string | null; sex: string | null; sex_other: string | null; breed: string | null;
  color: string | null; born_on: string | null; weight_lb: number | null; name: string | null; official_id: string | null; notes: string | null; sire_name: string | null; dam_name: string | null;
};
export type CheckedRow = { row: StockRow; problems: string[]; skip: boolean };

const HEADINGS: Record<string, SheetField> = {
  tag: "tag", "tag number": "tag", "ear tag": "tag", eartag: "tag", id: "tag", name: "name", kind: "kind", type: "kind", sex: "sex", breed: "breed", color: "color", colour: "color",
  born: "born", dob: "born", weight: "weight", wt: "weight", "official id": "official_id", eid: "official_id", notes: "notes", sire: "sire", dam: "dam", "used for": "use",
};
const headingOf = (cell: string): SheetField | null => HEADINGS[cell.toLowerCase().replace(/\(.*?\)/g, "").replace(/[_#.:]/g, " ").replace(/\s+/g, " ").trim()] ?? null;

function delimiterOf(text: string): string {
  const first = text.split(/\r?\n/).find((l) => l.trim()) ?? "";
  const count = (d: string) => first.replace(/"[^"]*"/g, "").split(d).length - 1;
  return count("\t") ? "\t" : count(";") > count(",") ? ";" : ",";
}
/** Lines and cells. Quoted cells keep commas, line breaks and doubled quotes. Empty lines are left out. */
export function parseSheet(input: string): string[][] {
  const text = input.replace(/^\uFEFF/, ""), delimiter = delimiterOf(text), rows: string[][] = [];
  let row: string[] = [], cell = "", quoted = false;
  const endCell = () => { row.push(cell.trim()); cell = ""; };
  const endRow = () => { endCell(); if (row.some(Boolean)) rows.push(row); row = []; };
  for (let i = 0; i < text.length; i++) {
    const c = text.charAt(i);
    if (quoted) {
      if (c !== '"') cell += c;
      else if (text.charAt(i + 1) === '"') { cell += c; i++; }
      else quoted = false;
    } else if (c === '"' && !cell.trim()) { quoted = true; cell = ""; }
    else if (c === delimiter) endCell();
    else if (c === "\n") endRow();
    else if (c !== "\r") cell += c;
  }
  endRow();
  return rows;
}
/** Which column is what, from the headings. Null when the first line isn't headings. The plain "tag" heading wins over "id". */
export function guessColumns(first: string[]): (SheetField | null)[] | null {
  const found = first.map(headingOf);
  if (!found.some(Boolean)) return null;
  const tagAt = first.findIndex((c, i) => found[i] === "tag" && c.trim().toLowerCase() !== "id");
  return found.map((f, i) => (f === "tag" && tagAt >= 0 ? (i === tagAt ? f : null) : found.indexOf(f) === i ? f : null));
}
/** The list as records. With no headings the first column is the tag. */
export function readSheet(input: string): { records: SheetRecord[]; headings: boolean } {
  const lines = parseSheet(input), first = lines[0];
  const columns = first ? guessColumns(first) : null;
  const records = (columns ? lines.slice(1) : lines).map((cells) => {
    const record: SheetRecord = {};
    // A ' put before = + - @ in our own download is taken off again.
    const clean = (v: string) => v.replace(/^'(?=[=+\-@])/, "");
    if (!columns) record.tag = clean(cells[0] ?? "");
    else columns.forEach((field, i) => { if (field) record[field] = clean(cells[i] ?? ""); });
    return record;
  });
  return { records, headings: Boolean(columns) };
}
/** YYYY-MM-DD from 2025-03-14, 3/14/2025, 2025-03 or 2025. Null when it isn't a day that exists. */
export function readDay(raw: string): string | null {
  const iso = /^(\d{4})(?:-(\d{1,2})(?:-(\d{1,2}))?)?$/.exec(raw.trim()), us = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(raw.trim());
  const parts = iso ? [iso[1], iso[2] ?? "1", iso[3] ?? "1"] : us ? [us[3], us[1], us[2]] : null;
  if (!parts) return null;
  const [y = "", m = "", d = ""] = parts;
  const day = `${y}-${m.padStart(2, "0")}-${d.padStart(2, "0")}`, at = new Date(`${day}T00:00:00Z`);
  return !Number.isNaN(at.getTime()) && at.toISOString().startsWith(day) && day >= BORN_FROM && day <= BORN_TO ? day : null;
}
const cut = (v: string | undefined, max: number) => (v ?? "").trim().slice(0, max).trim() || null;

/** One record as the database takes it, with what is wrong in words. A wrong cell is left empty; a line with no tag is skipped. */
export function toStockRow(record: SheetRecord): CheckedRow {
  const problems: string[] = [];
  const tag = cut(record.tag, TEXT.tag) ?? "";
  if (!tag) problems.push("No tag, so this line is skipped.");
  const kind = keyFor("kind", cut(record.kind, TEXT.word)), sex = keyFor("sex", cut(record.sex, TEXT.word)), use = keyFor("use", cut(record.use, TEXT.word));
  let weight: number | null = null;
  const rawWeight = (record.weight ?? "").replace(/,|\s|lbs?\.?$/gi, "");
  if (rawWeight) {
    const n = Math.round(Number(rawWeight));
    if (Number.isFinite(n) && n >= 1 && n <= WIDE.weight) weight = n;
    else problems.push(`Weight "${record.weight?.trim()}" isn't a number from 1 to ${WIDE.weight}, so it is left empty.`);
  }
  const born = record.born?.trim() ? readDay(record.born) : null;
  if (record.born?.trim() && !born) problems.push(`The date "${record.born.trim()}" wasn't read, so it is left empty.`);
  let official = cut(record.official_id, OFFICIAL.max);
  if (official && official.length < OFFICIAL.min) { official = null; problems.push("The official ID is too short, so it is left empty."); }
  return {
    row: {
      tag, kind: kind.key ?? "cattle", kind_other: kind.other, use_for: use.key, use_other: use.other, sex: sex.key, sex_other: sex.other, breed: cut(record.breed, TEXT.word),
      color: cut(record.color, COLOR_MAX), born_on: born, weight_lb: weight, name: cut(record.name, TEXT.name), official_id: official, notes: cut(record.notes, TEXT.notes),
      sire_name: cut(record.sire, TEXT.name), dam_name: cut(record.dam, TEXT.name),
    },
    problems, skip: !tag,
  };
}
/** Every line checked, also against the others: a tag or official ID can only be there once. */
export function checkRows(records: SheetRecord[]): CheckedRow[] {
  const tags = new Set<string>(), officials = new Set<string>();
  return records.map((record) => {
    const checked = toStockRow(record);
    if (checked.skip) return checked;
    const tag = checked.row.tag.toLowerCase(), official = checked.row.official_id?.toLowerCase();
    if (tags.has(tag)) return { ...checked, skip: true, problems: [...checked.problems, "This tag is in the file twice, so this line is skipped."] };
    tags.add(tag);
    if (official && officials.has(official)) return { row: { ...checked.row, official_id: null }, skip: false, problems: [...checked.problems, "This official ID is in the file twice, so it is left empty here."] };
    if (official) officials.add(official);
    return checked;
  });
}
