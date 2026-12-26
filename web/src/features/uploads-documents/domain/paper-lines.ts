import { horseFieldLabel } from "./fields-from-read.ts";
import { BILLS } from "./paper-records.ts";

// The lines the reader found on a paper, as the member checks them before they go on a horse.
export type PaperLine = { id: string; upload_id: string; grp: string; field: string; label: string | null; value: string | null; quote: string | null; unsure: boolean };
export type PaperFile = { uploadId: string; name: string; kind: string; needsHorse: boolean; lines: PaperLine[] };
export type LineAnswer = { id: string; value?: string; skip?: boolean };

// Same rule as horsegpt.paper_line_is_horse_fact: owners, riders, results and earnings change from paper to paper.
const KEPT_GROUPS = ["horse", "pedigree", "care", "dates", "membership"];
const COST_LINE = "money.total";
export const KEPT_FILTER = `grp.in.(${KEPT_GROUPS.join(",")}),field.eq.breeder,field.eq.care.vet_name,field.eq.${COST_LINE}`;
/** The total on a bill is a cost to keep. On an earnings report it is what the horse won, which the results already hold. */
export const isKept = (kind: string, field: string): boolean => field !== COST_LINE || BILLS.has(kind);

const PLAIN: Record<string, string> = {
  "care.test_date": "Test date", "care.expires_on": "Good until", "care.result": "Result", "care.lab": "Lab", "care.accession_no": "Lab number",
  "care.vet_name": "Vet", "care.next_due": "Next shots due", "care.visit_date": "Visit date", "care.certificate_no": "Certificate number",
  "money.total": "Total", "membership.association": "Association", "membership.member_no": "Member number", "membership.level": "Level",
  "membership.expires_on": "Good until", "membership.member_name": "Name on the card",
};
const SHOT = /^care\.shots\[(\d+)\]$/;

const PERCENT = 100;
/** Under the percent set in Admin. A line the reader gave no score for is not called unsure. */
export const isUnsure = (confidence: number | string | null, surePercent: number) => confidence !== null && Number(confidence) < surePercent / PERCENT;
export const needsLook = (l: Pick<PaperLine, "value" | "unsure">) => !l.value || l.unsure;

/** Plain words for a line: "sire.dam" is the sire's dam. */
export function lineLabel(field: string, label: string | null): string {
  if (/^(sire|dam)(\.(sire|dam))*$/.test(field)) {
    const words = field.split(".").map((w, i, all) => (i < all.length - 1 ? `${w}'s` : w)).join(" ");
    return words.charAt(0).toUpperCase() + words.slice(1);
  }
  const shot = SHOT.exec(field)?.[1];
  if (shot) return `Shot ${shot}: date and name`;
  const text = (label ?? "").trim() || PLAIN[field] || horseFieldLabel(field) || field.replace(/^horse\./, "").replace(/[_.[\]]+/g, " ").trim();
  return text.charAt(0).toUpperCase() + text.slice(1);
}

/** Lines to look at first, then the order on the paper. */
export const inOrder = (lines: PaperLine[]): PaperLine[] => [...lines.filter(needsLook), ...lines.filter((l) => !needsLook(l))];

const cleared = (l: PaperLine, typed: Record<string, string>) => typed[l.id] !== undefined && !typed[l.id]!.trim();

/** Only what the member changed goes back. An emptied box leaves the line out, and the database leaves out unread lines with nothing typed. */
export function answersFor(lines: PaperLine[], typed: Record<string, string>, skipped: Record<string, boolean>): LineAnswer[] {
  return lines.flatMap((l): LineAnswer[] => {
    if (skipped[l.id] || (l.value && cleared(l, typed))) return [{ id: l.id, skip: true }];
    const value = typed[l.id]?.trim();
    return value && value !== (l.value ?? "") ? [{ id: l.id, value }] : [];
  });
}

/** How many lines will be saved. */
export const savedCount = (lines: PaperLine[], typed: Record<string, string>, skipped: Record<string, boolean>): number =>
  lines.filter((l) => !skipped[l.id] && !cleared(l, typed) && (typed[l.id]?.trim() || l.value)).length;
