import "server-only";
import { longDate, todayIn, ymdIn } from "@/lib/care-dates";
import { AT_A_GLANCE, isSection, labelOf, monthsAgo, baseline, sectionOf, type Table } from "@/lib/care-report-plus";
import { detailWords, type ReportLine } from "@/lib/care-report";
import type { VitalRanges } from "@/lib/vitals-spec";
import { snapshotCsv } from "@/lib/care-share";
import { getTz } from "@core/config/tz";
import { callName, getHorse } from "./care";
import { loadReport, parseQuery } from "./care-report";
import { createShare, type ShareAsk } from "./care-share";

type Asked = Record<string, string | string[]>;
type Extras = Omit<ShareAsk, "animalId" | "files"> & { photos?: boolean; ranges?: VitalRanges };
const USUAL_MONTHS = 12;

/** What a vet reads first: allergies however old, and what's usual for this horse. */
function glanceTables(allergies: ReportLine[], usual: ReturnType<typeof baseline>): Table[] {
  return [
    { key: "allergies", label: "Allergies and reactions", columns: ["Date", "What", "Details"], rows: allergies.length ? allergies.map((a) => [a.date, a.title || a.kind, detailWords(a.details)]) : [["", "None written down", ""]] },
    ...(usual.length ? [{ key: "usual" as const, label: "This horse's own usual vitals", columns: ["Vital", "Usual", "From"], rows: usual.map((u) => [u.label, `${u.usual} ${u.unit}`, u.words]) }] : []),
  ];
}

/** Freezes a horse's report into a link that ends by itself. The report screen and the quick log box both make links here. */
export async function makeReportLink(horseId: string, asked: Asked, extras: Extras): Promise<{ ok: true; token: string; path: string } | { ok: false; error: string }> {
  const horse = await getHorse(horseId);
  if (!horse) return { ok: false, error: "That horse isn't on your list." };
  const tz = await getTz(), today = todayIn(tz), q = parseQuery(asked, today), rep = await loadReport(horse, q, { toShare: true });
  if (rep.missing || rep.failed) return { ok: false, error: "The report didn't load, so nothing was shared. Try again." };
  const kept = extras.photos ? rep.input.rows.filter((r) => { const s = sectionOf(r); return s && isSection(s) && q.sections.includes(s); }) : [];
  const files = kept.flatMap((r) => (r.filePaths ?? []).map((path) => ({ path, label: `${longDate(r.date)}: ${r.title || r.kind}` })));
  const dates = q.from || q.to ? `${q.from ? longDate(q.from) : "the start"} to ${q.to ? longDate(q.to) : longDate(today)}` : "all records";
  const about = [horse.name !== callName(horse) ? horse.name : null, horse.breed, horse.sex, horse.color, horse.foalYear ? `foaled ${horse.foalYear}` : null].filter(Boolean).join(" · ");
  const tables = [...(AT_A_GLANCE.includes(q.preset) ? glanceTables(rep.allergies, baseline(rep.input.readings, monthsAgo(today, USUAL_MONTHS), extras.ranges)) : []), ...rep.tables];
  const csv = snapshotCsv({
    title: `${callName(horse)}: ${q.preset === "emergency" ? "emergency card" : "care report"}`, sections: q.sections, made: longDate(today), files: files.map((f) => f.label),
    expires: longDate(ymdIn(new Date(Date.now() + extras.hours * 3_600_000), tz)), subtitle: [about, dates, q.sections.map(labelOf).join(", ")].filter(Boolean).join(" · "),
  }, tables);
  return createShare(csv, { animalId: horse.id, hours: extras.hours, label: extras.label, notes: extras.notes, files: files.map((f) => f.path) });
}
