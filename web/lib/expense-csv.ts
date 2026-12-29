// Money lines to and from CSV. Pure, so it runs on the server and in unit tests.
//   Export layouts: "quickbooks" (Date, Description, Amount: the 3-column bank file QuickBooks Online reads),
//   "xero" (Xero's bank statement columns), and "full" (ours, one row per horse, round-trips through import).
//   Import reads "full", QuickBooks-style and Xero-style files: it looks at the column names, not the order.
import { parseCsv, parseDate, parseMoney } from "./csv-results.ts";

export const EXPENSE_KINDS = ["vet", "farrier", "dental", "feed", "supplements", "bedding", "board", "training", "entries", "fuel",
  "hauling", "equipment", "insurance", "breeding", "staff", "other"] as const;
export type ExpenseKind = (typeof EXPENSE_KINDS)[number];
export const KIND_LABEL: Record<ExpenseKind, string> = {
  vet: "Vet", farrier: "Farrier", dental: "Dental", feed: "Feed", supplements: "Supplements", bedding: "Bedding", board: "Board",
  training: "Training", entries: "Entries", fuel: "Fuel", hauling: "Hauling", equipment: "Equipment", insurance: "Insurance",
  breeding: "Breeding", staff: "Staff", other: "Other",
};

export type ExportExpense = {
  id: string; date: string; kind: string; cents: number; vendor: string | null; notes: string | null;
  /** Money that came in. Bank layouts show it as a positive number. */
  in?: boolean;
  /** Horse names with the part each one pays. Empty = not tied to a horse. */
  horses: { name: string; cents: number }[];
};

export const money = (cents: number) => (cents / 100).toFixed(2);
export const dollars = (cents: number) => `${cents < 0 ? "-" : ""}$${(Math.abs(cents) / 100).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

// A cell: quoted when needed, and text that a spreadsheet could read as a formula gets a leading apostrophe.
export type Raw = { raw: string };
export const raw = (s: string): Raw => ({ raw: s }); // a number already formatted: never defanged
export function cell(v: string | number | Raw | null | undefined): string {
  if (v && typeof v === "object") return v.raw;
  let s = v == null ? "" : String(v);
  if (typeof v === "string" && /^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}
export const csvLine = (cells: (string | number | Raw | null | undefined)[]) => cells.map(cell).join(",");

export type Layout = "quickbooks" | "xero" | "full";
export const LAYOUTS: { key: Layout; label: string; help: string }[] = [
  { key: "quickbooks", label: "QuickBooks", help: "Date, Description, Amount. Use Bank uploads, then pick the file. Money out shows as a negative number, money in as a positive one." },
  { key: "xero", label: "Xero", help: "Xero's bank statement columns. Use Import a statement. Dates are year-month-day: pick that date format when asked." },
  { key: "full", label: "Spreadsheet (all columns)", help: "Date, Category, Horse, Amount, Vendor, Notes, In or out: one row per horse. You can import the money out back here." },
];

const us = (ymd: string) => `${ymd.slice(5, 7)}/${ymd.slice(8, 10)}/${ymd.slice(0, 4)}`;
const signed = (e: ExportExpense) => raw(`${e.in ? "" : "-"}${money(e.cents)}`);
const describe = (e: ExportExpense) => [e.vendor, KIND_LABEL[e.kind as ExpenseKind] ?? e.kind, e.horses.length ? e.horses.map((h) => h.name).join(" and ") : null, e.notes].filter(Boolean).join(" - ");

export function exportExpensesCsv(rows: ExportExpense[], layout: Layout): string {
  const L: string[] = [];
  if (layout === "quickbooks") {
    L.push("Date,Description,Amount");
    for (const e of rows) L.push(csvLine([us(e.date), describe(e), signed(e)]));
  } else if (layout === "xero") {
    L.push("*Date,*Amount,Payee,Description,Reference,Check Number");
    for (const e of rows) L.push(csvLine([e.date, signed(e), e.vendor ?? "", describe(e), e.id.slice(0, 8), ""]));
  } else {
    L.push("Date,Category,Horse,Amount,Vendor,Notes,In or out");
    for (const e of rows) {
      const parts = e.horses.length ? e.horses : [{ name: "", cents: e.cents }];
      for (const h of parts) L.push(csvLine([e.date, KIND_LABEL[e.kind as ExpenseKind] ?? e.kind, h.name, raw(money(h.cents)), e.vendor, e.notes, e.in ? "In" : "Out"]));
    }
  }
  return L.join("\r\n") + "\r\n";
}

// ---------------------------------------------------------------- import
export type ImportRow = { line: number; date: string; kind: ExpenseKind; cents: number; vendor: string | null; notes: string | null; horse: string | null; category: string | null };
export type ImportProblem = { line: number; message: string };
export type ImportResult = { rows: ImportRow[]; problems: ImportProblem[]; layout: string; moneyIn: number };
export const IMPORT_MAX_ROWS = 500;

const norm = (h: string) => h.toLowerCase().replace(/[^a-z]/g, "");
function find(headers: string[], names: string[]) {
  const n = headers.map(norm);
  for (const name of names) { const i = n.indexOf(name); if (i >= 0) return i; }
  return -1;
}

/** "Hay", "Vet bill", "Farrier" -> a kind from the list (our label, or the kind inside the words), else "other". */
export function guessKind(s: string): ExpenseKind {
  const t = s.toLowerCase();
  const exact = EXPENSE_KINDS.find((k) => k === t.trim() || KIND_LABEL[k].toLowerCase() === t.trim());
  if (exact) return exact;
  const hits: [RegExp, ExpenseKind][] = [[/\bvet|veterinar|clinic/, "vet"], [/farrier|shoe|trim/, "farrier"], [/dental|float/, "dental"], [/\bhay|grain|feed|pellet/, "feed"],
    [/supplement/, "supplements"], [/shaving|bedding|straw/, "bedding"], [/\bboard/, "board"], [/train|lesson|coach/, "training"], [/entry|entries|nominat/, "entries"],
    [/fuel|diesel|gas\b/, "fuel"], [/haul|trailer/, "hauling"], [/tack|equipment|blanket|saddle/, "equipment"], [/insur/, "insurance"], [/breed|stud|semen/, "breeding"],
    [/staff|payroll|wages/, "staff"]];
  return hits.find(([re]) => re.test(t))?.[1] ?? "other";
}

/** Read a CSV from our spreadsheet layout, QuickBooks or Xero. Amounts are money spent (a minus sign is dropped). */
export function importExpensesCsv(text: string): ImportResult {
  const t = parseCsv(text);
  const h = t.headers;
  const iDate = find(h, ["date", "transactiondate", "spenton", "posted"]);
  const iAmt = find(h, ["amount", "total", "debit", "spent", "cost"]);
  const iKind = find(h, ["category", "kind", "type", "account"]);
  const iHorse = find(h, ["horse", "animal"]);
  const iVendor = find(h, ["vendor", "payee", "name", "merchant"]);
  const iNotes = find(h, ["notes", "memo", "description", "reference"]);
  const iWay = find(h, ["inorout"]);
  const problems: ImportProblem[] = [];
  let moneyIn = 0;
  if (iDate < 0 || iAmt < 0) {
    return { rows: [], layout: "unknown", moneyIn, problems: [{ line: 1, message: "I couldn't find a Date column and an Amount column in the first row. Check the file has headers like Date and Amount." }] };
  }
  const layout = iHorse >= 0 && iKind >= 0 ? "spreadsheet" : h.some((x) => x.startsWith("*")) ? "Xero" : "QuickBooks or bank file";
  const rows: ImportRow[] = [];
  let cut = false;
  t.rows.forEach((r, n) => {
    const line = t.lines?.[n] ?? n + 2;
    if (r.every((c) => !c.trim())) return;
    if (iWay >= 0 && r[iWay]?.trim().toLowerCase() === "in") return void moneyIn++;
    if (rows.length >= IMPORT_MAX_ROWS) {
      if (!cut) problems.push({ line, message: `Only the first ${IMPORT_MAX_ROWS} rows are read at a time. Import the rest in another file.` });
      cut = true;
      return;
    }
    const date = parseDate(r[iDate] ?? "");
    const amt = parseMoney(r[iAmt] ?? "");
    if (!date) return void problems.push({ line, message: `Line ${line}: the date "${r[iDate] ?? ""}" isn't one I can read. Use year-month-day, like 2026-03-14.` });
    if (amt == null || Number.isNaN(amt)) return void problems.push({ line, message: `Line ${line}: the amount "${r[iAmt] ?? ""}" isn't a number.` });
    const vendor = (iVendor >= 0 ? r[iVendor] : "")?.slice(0, 120) || null;
    const notes = (iNotes >= 0 && iNotes !== iVendor ? r[iNotes] : "")?.slice(0, 1000) || null;
    const kind = iKind >= 0 && r[iKind] ? guessKind(r[iKind]) : guessKind(`${vendor ?? ""} ${notes ?? ""}`);
    rows.push({ line, date, kind, cents: Math.round(Math.abs(amt) * 100), vendor, notes, horse: iHorse >= 0 ? r[iHorse]?.trim() || null : null, category: iKind >= 0 ? r[iKind]?.trim() || null : null });
  });
  return { rows, problems, layout, moneyIn };
}

// ---------------------------------------------------------------- splits
/** Split an amount into equal parts that add back to the total exactly (the extra cents go to the first horses). */
export function equalSplit(cents: number, ids: string[]): { id: string; cents: number }[] {
  if (!ids.length) return [];
  const base = Math.floor(cents / ids.length);
  let extra = cents - base * ids.length;
  return ids.map((id) => ({ id, cents: base + (extra-- > 0 ? 1 : 0) }));
}

// ---------------------------------------------------------------- report
export type ReportExpense = { date: string; kind: string; cents: number; splits: { animalId: string; cents: number }[]; animalId: string | null };
export type Totals = { key: string; cents: number }[];

/** Totals by horse (a split counts each horse's part; null = not tied to a horse), by category, and by month (YYYY-MM). */
export function totals(rows: ReportExpense[]) {
  const horse = new Map<string, number>(), kind = new Map<string, number>(), month = new Map<string, number>();
  const add = (m: Map<string, number>, k: string, c: number) => m.set(k, (m.get(k) ?? 0) + c);
  let all = 0;
  for (const e of rows) {
    all += e.cents;
    add(kind, e.kind, e.cents);
    add(month, e.date.slice(0, 7), e.cents);
    if (e.splits.length) for (const s of e.splits) add(horse, s.animalId, s.cents);
    else add(horse, e.animalId ?? "", e.cents);
  }
  const list = (m: Map<string, number>, byKey = false): Totals => [...m].map(([key, cents]) => ({ key, cents }))
    .sort((a, b) => (byKey ? a.key.localeCompare(b.key) : b.cents - a.cents));
  return { all, byHorse: list(horse), byKind: list(kind), byMonth: list(month, true) };
}
