import { cleanDate, cleanResult, checkCoggins, type CogginsResult } from "./coggins-scan.ts";
import { addDays } from "../../../../lib/care-dates.ts";
import { CVI_DAYS } from "../config/limits.ts";

// What a checked paper turns into: a health record on the horse, or a cost. Only from lines the member said yes to.
export type CheckedLine = { field: string; value: string };
export type PaperRecord = {
  area: "travel" | "vaccines" | "health"; kind: "coggins" | "health_certificate" | "vaccine" | "vet_visit";
  title: string; date: string; endsOn: string | null; details: Record<string, string>;
};
export type PaperCost = { cents: number; date: string; vendor: string | null; kind: "vet" | "farrier" | "other" };
export type PaperWarning = "positive" | "noDate" | null;
export type MadeFromPaper = { records: PaperRecord[]; cost: PaperCost | null; warning: PaperWarning };

const NOTHING: MadeFromPaper = { records: [], cost: null, warning: null };
const CENTS = 100;
const DATE_IN_TEXT = /\d{4}-\d{2}-\d{2}|\d{1,2}[/.-]\d{1,2}[/.-]\d{2,4}/;

/** Papers about the member, not about one horse. */
export const NO_HORSE_NEEDED: ReadonlySet<string> = new Set(["membership_card", "receipt_invoice"]);
/** "money.total" is a cost on these. On an earnings report it is what the horse won. */
export const BILLS: ReadonlySet<string> = new Set(["vet_bill", "receipt_invoice", "farrier_note"]);

const getter = (lines: CheckedLine[]) => (field: string) => lines.find((l) => l.field === field)?.value.trim() ?? "";
const filled = (d: Record<string, string>) => Object.fromEntries(Object.entries(d).filter(([, v]) => v));

function coggins(get: (f: string) => string, today: string): MadeFromPaper {
  const c = checkCoggins({ testDate: get("care.test_date"), expiresOn: get("care.expires_on"), result: get("care.result") }, today);
  if (!c.ok) return { ...NOTHING, warning: "noDate" };
  const result: CogginsResult = cleanResult(get("care.result"));
  const details = filled({ from: "paper", expires_on: c.expiresOn, result, lab: get("care.lab"), accession_no: get("care.accession_no"), givenBy: get("care.vet_name") });
  // A positive horse has nothing "good until": no end date, so no screen can call it in date.
  if (result === "positive") {
    delete details.expires_on;
    return { ...NOTHING, warning: "positive", records: [{ area: "travel", kind: "coggins", title: "Coggins test: POSITIVE", date: c.testDate, endsOn: c.testDate, details }] };
  }
  return { ...NOTHING, records: [{ area: "travel", kind: "coggins", title: "Coggins test", date: c.testDate, endsOn: c.expiresOn, details }] };
}

function certificate(get: (f: string) => string, today: string): MadeFromPaper {
  const date = cleanDate(get("care.test_date"));
  if (!date || date > today) return { ...NOTHING, warning: "noDate" };
  const endsOn = cleanDate(get("care.expires_on")) ?? addDays(date, CVI_DAYS);
  const details = filled({ from: "paper", expires_on: endsOn, certificate_no: get("care.certificate_no"), givenBy: get("care.vet_name") });
  return { ...NOTHING, records: [{ area: "travel", kind: "health_certificate", title: "Health certificate", date, endsOn, details }] };
}

/** One record for each shot that has a date. `next` goes on the newest ones, the shots it was printed for. */
function shots(lines: CheckedLine[], get: (f: string) => string, today: string): MadeFromPaper {
  const read = lines.filter((l) => l.field.startsWith("care.shots")).flatMap((l) => {
    const text = DATE_IN_TEXT.exec(l.value)?.[0];
    const date = cleanDate(text);
    const product = l.value.replace(text ?? "", "").replace(/^[\s,:;()-]+|[\s,:;()-]+$/g, "");
    return date && date <= today && product ? [{ date, product }] : [];
  });
  if (!read.length) return { ...NOTHING, warning: lines.some((l) => l.field.startsWith("care.shots")) ? "noDate" : null };
  const newest = read.map((s) => s.date).sort().at(-1);
  const next = cleanDate(get("care.next_due"));
  return { ...NOTHING, records: read.map(({ date, product }) => ({
    area: "vaccines", kind: "vaccine", title: product, date, endsOn: date === newest && next && next > date ? next : null,
    details: filled({ from: "paper", product, givenBy: get("care.vet_name") }),
  })) };
}

export function centsOf(text: string): number | null {
  const m = /^\$?\s*(\d{1,3}(?:,\d{3})+|\d{1,9})(\.\d{1,2})?$/.exec(text.trim());
  return m ? Math.round(Number(`${m[1]!.replace(/,/g, "")}${m[2] ?? ""}`) * CENTS) : null;
}

function bill(kind: string, get: (f: string) => string, today: string): MadeFromPaper {
  const cents = centsOf(get("money.total"));
  if (!cents) return NOTHING;
  const seen = cleanDate(get("care.visit_date") || get("money.date"));
  const by = kind === "vet_bill" ? "vet" : kind === "farrier_note" ? "farrier" : "other";
  return { ...NOTHING, cost: { cents, date: seen && seen <= today ? seen : today, vendor: get("care.vet_name") || get("money.vendor") || null, kind: by } };
}

export function madeFromPaper(kind: string, lines: CheckedLine[], today: string): MadeFromPaper {
  const get = getter(lines);
  if (kind === "coggins") return coggins(get, today);
  if (kind === "health_certificate") return certificate(get, today);
  if (kind === "vaccine_record") return shots(lines, get, today);
  return BILLS.has(kind) ? bill(kind, get, today) : NOTHING;
}
