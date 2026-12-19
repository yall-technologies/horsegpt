// Tax lines for horse-business expenses (IRS Schedule F, Part II) and the IRS business mileage rate. Pure.
// This sorts what you typed into the lines an accountant will look for. It is not tax advice: whether horses are a business
// (Schedule F) or a hobby is for you and your accountant to decide.
import { csvLine, KIND_LABEL, raw, money, type ExpenseKind } from "./expense-csv.ts";

export const SOURCES = [
  { label: "IRS 2026 Schedule F (Form 1040), Part II farm expense lines 10 to 33", url: "https://www.irs.gov/pub/irs-pdf/f1040sf.pdf",
    supports: "Line numbers and names used in SCHEDULE_F below (10 Car and truck, 16 Feed, 18 Freight and trucking, 19 Gasoline fuel and oil, 20 Insurance, 22 Labor hired, 24 Rent or lease, 28 Supplies, 31 Veterinary breeding and medicine, 32 Other expenses)", checked: "checked 2026-12-16" },
  { label: "IRS Instructions for Schedule F (Form 1040)", url: "https://www.irs.gov/pub/irs-pdf/i1040sf.pdf",
    supports: "Which line a cost belongs on. The farrier, board, training and entry fee choices below are our reading of 'Other expenses'; the IRS list does not name them. Confirm with your accountant.", checked: "could not open the instructions text: only the form page was read on 2026-12-16" },
  { label: "IRS news release: 2026 business standard mileage rate 72.5 cents per mile", url: "https://www.irs.gov/newsroom/irs-sets-2026-business-standard-mileage-rate-at-725-cents-per-mile-up-25-cents",
    supports: "MILEAGE_RATE_CENTS_2026 = 72.5, effective January 1, 2026 (Notice 2026-10)", checked: "checked 2026-12-16" },
] as const;

/** IRS business standard mileage rate for 2026, in cents per mile. The person can change it on the mileage form. */
export const MILEAGE_RATE_CENTS_2026 = 72.5;

export type SchedLine = { line: string; label: string };
export const SCHEDULE_F = {
  car: { line: "10", label: "Car and truck expenses" },
  feed: { line: "16", label: "Feed" },
  freight: { line: "18", label: "Freight and trucking" },
  fuel: { line: "19", label: "Gasoline, fuel, and oil" },
  insurance: { line: "20", label: "Insurance (other than health)" },
  labor: { line: "22", label: "Labor hired" },
  rent: { line: "24b", label: "Rent or lease: other (land, animals, etc.)" },
  supplies: { line: "28", label: "Supplies" },
  vet: { line: "31", label: "Veterinary, breeding, and medicine" },
  other: { line: "32", label: "Other expenses" },
} satisfies Record<string, SchedLine>;
export const KIND_TO_LINE: Record<ExpenseKind, keyof typeof SCHEDULE_F> = {
  vet: "vet", dental: "vet", breeding: "vet", farrier: "other", feed: "feed", supplements: "feed", bedding: "supplies", board: "other",
  training: "other", entries: "other", fuel: "fuel", hauling: "freight", equipment: "supplies", insurance: "insurance", staff: "labor", other: "other",
};
/** What to write beside an "Other expenses" line so the total can be explained. */
export const OTHER_NOTE: Partial<Record<ExpenseKind, string>> = { farrier: "Farrier", board: "Board", training: "Training", entries: "Entry fees", other: "Other" };

export const isMileage = (e: { vendor: string | null }) => e.vendor === "Mileage";

export type SchedRow = { kind: string; vendor: string | null; cents: number };
export type SchedTotal = { line: string; label: string; cents: number; parts: { name: string; cents: number }[] };

export function scheduleFSummary(rows: SchedRow[]): { lines: SchedTotal[]; total: number } {
  const by = new Map<string, SchedTotal>();
  let total = 0;
  for (const e of rows) {
    const k = e.kind as ExpenseKind;
    const def = isMileage(e) ? SCHEDULE_F.car : SCHEDULE_F[KIND_TO_LINE[k] ?? "other"];
    const t = by.get(def.line) ?? { line: def.line, label: def.label, cents: 0, parts: [] };
    t.cents += e.cents; total += e.cents;
    const name = isMileage(e) ? "Business mileage" : def.line === "32" ? OTHER_NOTE[k] ?? KIND_LABEL[k] ?? e.kind : KIND_LABEL[k] ?? e.kind;
    const p = t.parts.find((x) => x.name === name);
    if (p) p.cents += e.cents; else t.parts.push({ name, cents: e.cents });
    by.set(def.line, t);
  }
  const num = (l: string) => parseFloat(l) + (/[a-z]$/.test(l) ? 0.5 : 0);
  return { lines: [...by.values()].sort((a, b) => num(a.line) - num(b.line)), total };
}

export function scheduleFCsv(year: string, s: ReturnType<typeof scheduleFSummary>): string {
  const L = [csvLine(["Schedule F line", "Name", "What is in it", "Amount"])];
  for (const l of s.lines) L.push(csvLine([l.line, l.label, l.parts.map((p) => `${p.name} ${money(p.cents)}`).join("; "), raw(money(l.cents))]));
  L.push(csvLine(["", `Total expenses for ${year}`, "", raw(money(s.total))]));
  L.push(csvLine(["", "Sorted for your accountant. Not tax advice. Lines from the IRS Schedule F, Part II.", "", ""]));
  return L.join("\r\n") + "\r\n";
}

// ---------------------------------------------------------------- mileage
export type Trip = { miles: number; rateCents: number; route: string };
/** Cents for a trip, rounded to the cent. */
export const mileageCents = (miles: number, rateCents: number) => Math.round(miles * rateCents);
/** The words saved in the expense notes. */
export const mileageNotes = (t: Trip) => `Mileage: ${t.miles} mi at ${t.rateCents} cents a mile${t.route ? `: ${t.route}` : ""}`;
export function parseMileage(notes: string | null): { miles: number; rateCents: number } | null {
  const m = /^Mileage: ([\d.]+) mi at ([\d.]+) cents/.exec(notes ?? "");
  return m ? { miles: Number(m[1]), rateCents: Number(m[2]) } : null;
}
