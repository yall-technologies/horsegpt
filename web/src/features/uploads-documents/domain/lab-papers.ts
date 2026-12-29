import { cleanDate, cleanResult } from "./coggins-scan.ts";

// Lab test lines on a horse, kept paper by paper: this year's date never stands beside last year's result.
export type LabFact = { upload_id: string | null; file_name: string | null; field: string; value: string };
export type LabPaper = {
  key: string; file: string | null; coggins: boolean; testDate: string | null; result: string | null; positive: boolean;
  /** Another paper with the same test date says something else. */
  disagrees: boolean;
  lines: { field: string; value: string }[];
};

export const isLabLine = (field: string): boolean => field.startsWith("care.");
const COGGINS_ONLY = ["care.test_date", "care.result", "care.expires_on", "care.lab", "care.accession_no"];
const ORDER = [...COGGINS_ONLY, "care.vet_name"];
const place = (field: string) => (ORDER.includes(field) ? ORDER.indexOf(field) : ORDER.length);

function onePaper(key: string, facts: LabFact[]): LabPaper {
  const of = (field: string) => facts.find((f) => f.field === field)?.value.trim() || null;
  const date = of("care.test_date");
  const result = of("care.result");
  return {
    key, file: facts[0]?.file_name ?? null, coggins: facts.some((f) => COGGINS_ONLY.includes(f.field)),
    testDate: cleanDate(date) ?? date, result, positive: cleanResult(result) === "positive", disagrees: false,
    lines: facts.map(({ field, value }) => ({ field, value })).sort((a, b) => place(a.field) - place(b.field)),
  };
}

const says = (p: LabPaper) => cleanResult(p.result) || p.result?.toLowerCase() || "";
const sortDate = (p: LabPaper) => cleanDate(p.testDate) ?? "";

/** One entry for each paper, newest test date first. A paper without a readable test date comes last. */
export function labPapers(facts: readonly LabFact[]): LabPaper[] {
  const byPaper = new Map<string, LabFact[]>();
  for (const f of facts.filter((x) => isLabLine(x.field))) {
    const key = f.upload_id ?? "";
    byPaper.set(key, [...(byPaper.get(key) ?? []), f]);
  }
  const papers = [...byPaper].map(([key, own]) => onePaper(key, own));
  const clash = (p: LabPaper) => papers.some((o) => o !== p && sortDate(p) && sortDate(o) === sortDate(p) && says(o) && says(p) && says(o) !== says(p));
  return papers.map((p) => ({ ...p, disagrees: p.coggins && clash(p) })).sort((a, b) => sortDate(b).localeCompare(sortDate(a)));
}
