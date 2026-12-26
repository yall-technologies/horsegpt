import type { FactRead, FileRead } from "./extract-core-shared.ts";
import { isoDate } from "./iso-date.ts";
import { kindFromTitle } from "./kind-from-title.ts";

// Turns what the model read from one file into the lines the reading queue stores (horsegpt.extraction_complete).
export type ReadField = {
  grp: "document" | "horse" | "pedigree" | "people" | "results" | "money" | "care" | "dates" | "membership";
  field: string; label: string; value: string | null; value_json?: object; unknown?: boolean;
  confidence?: number | null; region?: string; quote?: string;
};
export type ReadResult = { kind: string; report_date: string | null; retake_tip: string | null; model: string | null; ms: number; fields: ReadField[] };

/** The names record_types and format_profiles use for each fact about the horse. */
const HORSE_FIELDS = [
  ["name", "horse.registered_name", "Registered name"], ["reg_no", "horse.reg_no", "Registration number"],
  ["breed", "horse.breed", "Breed"], ["color", "horse.color", "Color"], ["sex", "horse.sex", "Sex"],
  ["foal_date", "horse.foal_date", "Foal date"], ["foaled_in", "horse.state_foaled", "Foaled in"], ["conception", "horse.conception", "Conception"],
] as const satisfies readonly (readonly [keyof FileRead["horse"], string, string])[];

/** The plain name of a stored horse line, for screens that only have its field. */
export const horseFieldLabel = (field: string): string | undefined => HORSE_FIELDS.find(([, f]) => f === field)?.[2];

const PERSON_FIELDS = { breeder: "breeder", owner: "owners", rider: "riders", producer: "event.producer" } as const;
const PLAIN_RETAKE = "That file couldn't be read. Send a clearer photo or the original PDF.";

/** The record type for what the model saw. A health paper is told apart by its printed title. */
export function recordKind(read: FileRead): string {
  if (read.document_kind === "registration_paper") return "registration_certificate";
  const health = read.document_kind === "health_paper";
  if (!health && read.document_kind !== "other") return read.document_kind;
  const named = kindFromTitle(read.document_title, health);
  if (named) return named;
  if (!health) return "other";
  if (/vaccin/i.test(read.document_title)) return "vaccine_record";
  return /certificate/i.test(read.document_title) ? "health_certificate" : "vet_record";
}

const has = (f: FactRead) => Boolean(f.value?.trim());
const parentPath = (path: string) => [...path].map((c) => (c === "S" ? "sire" : "dam")).join(".");

// A health paper names a vet and an owner, never a rider; and a place always has a letter in it.
const notOnPaper = (read: FileRead, role: string) => read.document_kind === "health_paper" && role === "rider";
const isLine = (read: FileRead, key: (typeof HORSE_FIELDS)[number][0]) => has(read.horse[key]) && (key !== "foaled_in" || /\p{L}/u.test(read.horse[key].value ?? ""));

export function fieldsFromRead(read: FileRead): ReadField[] {
  const horse = HORSE_FIELDS.filter(([key]) => isLine(read, key)).map(([key, field, label]): ReadField => {
    const { value, confidence, region, quote } = read.horse[key];
    return { grp: "horse", field, label, value, confidence, region, quote };
  });
  const pedigree = read.ancestors.map((a): ReadField => ({
    grp: "pedigree", field: parentPath(a.path), label: "Ancestor", value: a.name,
    value_json: { name: a.name, reg_no: a.reg_no, year: a.year }, confidence: a.confidence, region: a.region,
  }));
  const people = read.people.filter((p) => !notOnPaper(read, p.role)).map((p): ReadField => ({
    grp: "people", field: PERSON_FIELDS[p.role], label: p.role, value: p.name,
    value_json: { name: p.name, years: p.years }, confidence: p.confidence, region: p.region,
  }));
  const results = read.placings.map((p): ReadField => ({ grp: "results", field: "results[]", label: "Result", value: `${p.date} ${p.show}`.trim(), value_json: p }));
  const money: ReadField[] = [];
  if (read.earnings_by_year.length) money.push({ grp: "money", field: "earnings_by_year", label: "Earnings by year", value: null, value_json: read.earnings_by_year });
  if (read.earnings_total !== null) money.push({ grp: "money", field: "money.total", label: "Total earnings", value: String(read.earnings_total) });
  const title: ReadField[] = read.document_title.trim() ? [{ grp: "document", field: "document_type", label: "Document", value: read.document_title }] : [];
  return [...title, ...horse, ...pedigree, ...people, ...money, ...results];
}

/** `more` holds the lines read with the paper's own form. */
export function readResult(read: FileRead, model: string | null, ms: number, more: ReadField[] = []): ReadResult {
  return {
    kind: recordKind(read), report_date: isoDate(read.report_date), model, ms,
    retake_tip: read.readable ? null : read.retake_tip?.trim() || PLAIN_RETAKE,
    fields: read.readable ? [...fieldsFromRead(read), ...more] : [],
  };
}
