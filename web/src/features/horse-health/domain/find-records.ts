import { CARE_FIELDS, fieldWords, isCareField } from "../../../../lib/care-fields.ts";
import { isYmd } from "../../../../lib/care-dates.ts";

// Search across every health record a horse has. Pure, unit-tested in tests/unit/horse-health-records.test.mjs.
export type RecordFilter = { words: string; kind: string; from: string; to: string };
/** The parts of a record a search looks at. */
export type Findable = { kind: string; title: string; date: string; details: Record<string, unknown> };
export const NO_FILTER: RecordFilter = { words: "", kind: "", from: "", to: "" };
export const isFiltering = (f: RecordFilter) => Object.values(f).some(Boolean);

const WORDS_MAX = 80, KIND_MAX = 40;
/** The search box and its filters, as they came in the page's address. */
export function toFilter(sp: { q?: string; kind?: string; from?: string; to?: string }): RecordFilter {
  const day = (v?: string) => (isYmd(v) ? v : "");
  return { words: sp.q?.trim().slice(0, WORDS_MAX) ?? "", kind: sp.kind?.slice(0, KIND_MAX) ?? "", from: day(sp.from), to: day(sp.to) };
}

/** Everything a person could look for on a record: its title, its kind, and every box, in words. */
export function recordText(r: Findable, kindName: string): string {
  const boxes = Object.entries(r.details).flatMap(([k, v]) => (typeof v === "string" ? [isCareField(k) ? fieldWords(k, v) : v] : Array.isArray(v) ? v.map((x) => String(x).replace(/_/g, " ")) : []));
  return [r.title, kindName, ...boxes].join(" ").toLowerCase();
}

export function findRecords<T extends Findable>(records: T[], f: RecordFilter, kindName: (key: string) => string): T[] {
  const words = f.words.toLowerCase().split(/\s+/).filter(Boolean);
  return records.filter((r) => (!f.kind || r.kind === f.kind) && (!f.from || r.date >= f.from) && (!f.to || r.date <= f.to)
    && (!words.length || words.every((w) => recordText(r, kindName(r.kind)).includes(w))));
}

/** The boxes of a record worth a line under its title, in the order the boxes are listed. Notes get their own line. */
export function boxLines(r: Findable): { label: string; value: string }[] {
  return Object.keys(CARE_FIELDS).filter(isCareField).flatMap((k) => {
    if (k === "findings" || k === "spots") return [];
    const v = r.details[k];
    return typeof v === "string" && v && v !== r.title ? [{ label: CARE_FIELDS[k].label, value: fieldWords(k, v) }] : [];
  });
}
