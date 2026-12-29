// A horse's care report in sections (health, shots, deworming, farrier, dental, vitals, meds, feed, expenses), the vet-visit summary,
// the sale packet and the monthly treatment overview. Pure: the same tables feed the screen, print, CSV and the share link.
import { csvLine, dollars, raw, money } from "./expense-csv.ts";
import { detailWords, type ReportLine } from "./care-report.ts";
import { VITALS, checkVital, type Reading, type VitalKey, type VitalRanges } from "./vitals.ts";

export const SECTIONS = [
  { key: "health", label: "Health and vet visits" },
  { key: "vaccines", label: "Vaccines" },
  { key: "deworming", label: "Deworming and fecal egg counts" },
  { key: "farrier", label: "Farrier" },
  { key: "dental", label: "Dental" },
  { key: "papers", label: "Coggins and health papers" },
  { key: "vitals", label: "Vitals and weight" },
  { key: "meds", label: "Medications" },
  { key: "feed", label: "Feed plan" },
  { key: "expenses", label: "Expenses" },
] as const;
export type SectionKey = (typeof SECTIONS)[number]["key"];
export const isSection = (s: string): s is SectionKey => SECTIONS.some((x) => x.key === s);
export const labelOf = (k: SectionKey) => SECTIONS.find((s) => s.key === k)!.label;

export type PresetKey = "all" | "vet" | "sale" | "emergency";
export const PRESETS: { key: PresetKey; label: string; help: string; sections: SectionKey[]; months: number | null }[] = [
  { key: "all", label: "Everything", help: "Pick the sections yourself.", sections: SECTIONS.map((s) => s.key), months: null },
  { key: "vet", label: "For a new vet or show office", help: "Last 12 months of visits and shots, current medicines, your horse's usual vitals, allergies and notes.", sections: ["health", "vaccines", "deworming", "papers", "vitals", "meds"], months: 12 },
  { key: "sale", label: "Sale or pre-purchase packet", help: "Shots, deworming, papers, health and vet history, farrier, dental and vitals. No money.", sections: ["health", "vaccines", "deworming", "papers", "farrier", "dental", "vitals", "meds"], months: null },
  { key: "emergency", label: "Emergency card", help: "What a vet needs who has never met this horse: allergies, medicines now, usual vitals, shots and history. Make a link with a code to scan and hang it on the stall.", sections: ["health", "vaccines", "vitals", "meds"], months: null },
];
/** Presets that open with allergies and the horse's own usual vitals. */
export const AT_A_GLANCE: readonly PresetKey[] = ["vet", "emergency"];

/** Which section a report row belongs in (null = not in the report: training, results, breeding and the like). */
export function sectionOf(r: Pick<ReportLine, "area" | "kind">): SectionKey | null {
  const k = r.kind.toLowerCase(), a = r.area.toLowerCase();
  if (k === "vaccine") return "vaccines";
  if (k === "deworming" || k === "fecal egg count") return "deworming";
  if (k === "coggins test" || k.startsWith("health certificate") || k === "equine passport" || k === "document") return "papers";
  if (k === "medication dose") return "meds";
  if (k === "measurement" || k === "weight" || k === "body condition score") return "vitals";
  if (a.startsWith("farrier")) return "farrier";
  if (a === "dental") return "dental";
  if (a.startsWith("feed")) return "feed";
  if (a.startsWith("health") || k === "pre-purchase exam") return "health";
  return null;
}

export type Table = { key: SectionKey | "allergies" | "usual"; label: string; columns: string[]; rows: string[][] };
export type MedRow = { drug: string; dose: string; route: string | null; everyHours: number; starts: string; ends: string | null; notes: string | null };
export type FeedRow = { time: string; items: string; notes: string | null };
export type ExpRow = { date: string; kind: string; vendor: string | null; cents: number; notes: string | null };
export type ReportInput = { rows: ReportLine[]; readings: Reading[]; meds: MedRow[]; feed: FeedRow[]; expenses: ExpRow[] };

const every = (h: number) => (h % 24 === 0 ? (h === 24 ? "once a day" : `every ${h / 24} days`) : `every ${h} hours`);
const recordTable = (key: SectionKey, rows: ReportLine[]): Table => ({
  key, label: labelOf(key), columns: ["Date", "What", "Details", "By", "Next due / expires"],
  rows: rows.map((r) => [r.date, r.title || r.kind, detailWords(r.details), r.provider ?? "", [r.nextDue ? `Due ${r.nextDue}` : "", r.expires ? `Expires ${r.expires}` : ""].filter(Boolean).join("; ")]),
});

/** The tables for the chosen sections, in the fixed section order. Empty sections stay in (rows = []) so the page can say "nothing on file". */
export function buildTables(input: ReportInput, keys: SectionKey[]): Table[] {
  const out: Table[] = [];
  for (const s of SECTIONS) {
    if (!keys.includes(s.key)) continue;
    const mine = input.rows.filter((r) => sectionOf(r) === s.key);
    if (s.key === "vitals") {
      out.push({ key: s.key, label: s.label, columns: ["Date", "Temp °F", "Pulse", "Breaths", "Weight lb", "Body score", "Note"],
        rows: input.readings.slice().sort((a, b) => b.date.localeCompare(a.date)).map((r) => [r.date, r.temp ?? "", r.pulse ?? "", r.resp ?? "", r.weight ?? "", r.bcs ?? "", r.note ?? ""].map(String)) });
    } else if (s.key === "meds") {
      const t = recordTable("meds", mine);
      const plans = input.meds.map((m) => [m.starts, m.drug, [m.dose, m.route, every(m.everyHours)].filter(Boolean).join(", "), "", m.ends ? `Until ${m.ends}` : ""]);
      out.push({ ...t, rows: [...plans, ...t.rows].sort((a, b) => (b[0] ?? "").localeCompare(a[0] ?? "")) });
    } else if (s.key === "feed") {
      out.push({ key: s.key, label: s.label, columns: ["Feeding", "What", "Notes"], rows: [...input.feed.map((f) => [f.time, f.items, f.notes ?? ""]), ...mine.map((r) => [r.date, r.title || r.kind, detailWords(r.details)])] });
    } else if (s.key === "expenses") {
      out.push({ key: s.key, label: s.label, columns: ["Date", "Category", "Paid to", "Amount", "Notes"], rows: input.expenses.map((e) => [e.date, e.kind, e.vendor ?? "", dollars(e.cents), e.notes ?? ""]) });
    } else out.push(recordTable(s.key, mine));
  }
  return out;
}

export function tableCsv(t: Table): string {
  return [csvLine(t.columns), ...t.rows.map((r) => csvLine(r))].join("\r\n") + "\r\n";
}
/** Every chosen section in one CSV: a Section column first. */
export function tablesCsv(ts: Table[]): string {
  const width = Math.max(1, ...ts.map((t) => t.columns.length));
  const L = [csvLine(["Section", ...Array.from({ length: width }, (_, i) => `Column ${i + 1}`)])];
  for (const t of ts) { L.push(csvLine([t.label, ...t.columns])); for (const r of t.rows) L.push(csvLine([t.label, ...r])); }
  return L.join("\r\n") + "\r\n";
}

// ---------------------------------------------------------------- vet-visit summary
const median = (n: number[]) => { const s = n.slice().sort((a, b) => a - b); const m = s.length >> 1; return s.length ? (s.length % 2 ? s[m] : ((s[m - 1] ?? 0) + (s[m] ?? 0)) / 2) : null; };
export type Baseline = { key: VitalKey; label: string; unit: string; usual: number; count: number; words: string };
/** The horse's own usual vitals: the middle value of readings in the window, with how many readings it comes from. Needs 3 or more. */
export function baseline(readings: Reading[], since: string, ranges?: VitalRanges): Baseline[] {
  const out: Baseline[] = [];
  const pick: [VitalKey, (r: Reading) => number | undefined][] = [["temp", (r) => r.temp], ["pulse", (r) => r.pulse], ["resp", (r) => r.resp], ["weight", (r) => r.weight]];
  for (const [key, f] of pick) {
    const v = readings.filter((r) => r.date >= since).map(f).filter((x): x is number => x != null);
    const m = v.length >= 3 ? median(v) : null;
    if (m == null) continue;
    const s = VITALS[key];
    const c = checkVital(key, m, "adult", ranges);
    out.push({ key, label: s.label, unit: s.unit, usual: Math.round(m * 10) / 10, count: v.length, words: key === "weight" ? `${v.length} readings` : `${v.length} readings. ${c.status === "normal" ? "In the usual range for a resting adult horse." : "Outside the usual range for a resting adult horse."}` });
  }
  return out;
}
export const allergyRows = (rows: ReportLine[]) => rows.filter((r) => r.kind.toLowerCase().startsWith("allergy"));
export function monthsAgo(today: string, n: number) {
  const t = Number(today.slice(0, 4)) * 12 + Number(today.slice(5, 7)) - 1 - n;
  return `${Math.floor(t / 12)}-${String((t % 12) + 1).padStart(2, "0")}-${today.slice(8, 10)}`;
}

// ---------------------------------------------------------------- monthly treatment overview (all horses)
export type OverviewRecord = { animalId: string | null; date: string; area: string; kind: string; title: string; cost: number | null };
export type OverviewHorse = { id: string; name: string; rows: OverviewRecord[]; cost: number };
const TREAT_AREAS = new Set(["health", "vaccines", "farrier", "dental"]);
/** One month, every horse: what was done and what it cost (for invoicing). Treatments = health, vaccines, farrier and dental records. */
export function monthlyOverview(records: OverviewRecord[], ym: string, horses: { id: string; name: string }[]): OverviewHorse[] {
  return horses.map((h) => {
    const rows = records.filter((r) => r.animalId === h.id && r.date.slice(0, 7) === ym && TREAT_AREAS.has(r.area)).sort((a, b) => a.date.localeCompare(b.date));
    return { id: h.id, name: h.name, rows, cost: rows.reduce((n, r) => n + Math.round((r.cost ?? 0) * 100), 0) };
  }).filter((h) => h.rows.length);
}
export function overviewCsv(ym: string, hs: OverviewHorse[]): string {
  const L = [csvLine(["Month", "Horse", "Date", "Area", "Type", "What", "Cost"])];
  for (const h of hs) for (const r of h.rows) L.push(csvLine([ym, h.name, r.date, r.area, r.kind, r.title, r.cost == null ? "" : raw(money(Math.round(r.cost * 100)))]));
  return L.join("\r\n") + "\r\n";
}
