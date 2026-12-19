import { type Extraction, type HorseRecordData, type Proposal, type ResultRow, SOURCE, type SourceKind } from "./extract-core-shared.ts";
import { normName } from "./norm-name.ts";

// ---------- Applying the member's answers ----------

export type Decisions = Record<string, string>;

export type WritePlan = {
  saveHorse: boolean;
  horse: { name: string; reg_no: string | null; registry_ids: string[] };
  createHorses: { name: string; reg_no: string | null; role: string }[];
  linkHorses: { name: string; registry_ids: string[]; role: string }[];
  people: { name: string; roles: string[]; link: boolean }[];
  results: ResultRow[];
  confirmed: string[];
};


// What gets saved after the member answers. Unanswered questions count as "not yet": nothing is saved
// for them. "No, different horse" on the first question saves nothing at all.
export function applyDecisions(p: Proposal, d: Decisions, extractions: Extraction[]): { record: HorseRecordData; plan: WritePlan } {
  const record: HorseRecordData = structuredClone(p.draft);
  const plan: WritePlan = { saveHorse: d.horse === "yes", horse: { name: p.subject, reg_no: null, registry_ids: [] }, createHorses: [], linkHorses: [], people: [], results: [], confirmed: [] };
  if (!plan.saveHorse) return { record, plan };
  const paper = extractions.find((e) => normName(e.read.horse.name.value ?? "") === normName(p.subject));
  plan.horse.reg_no = paper?.read.horse.reg_no.value ?? null;
  if (d.sire !== "create") {
    record.pedigree = record.pedigree.map((n) => (n.path === "S" ? { ...n, status: "skipped" } : n));
    record.offspring = record.offspring.filter((o) => !o.title.startsWith("Sire"));
  }
  if (d.dam !== "link") {
    record.pedigree = record.pedigree.map((n) => (n.path === "D" && n.status === "linked" ? { ...n, status: "skipped" } : n));
  }
  if (d.people !== "link") record.people = record.people.map((x) => ({ ...x, linked: false }));
  if (d.results !== "add") { record.earnings = null; record.laterResults = []; record.question = null; }
  for (const n of record.pedigree) {
    if (n.status === "new") plan.createHorses.push({ name: n.name, reg_no: n.regNo, role: n.path });
    if (n.status === "linked") plan.linkHorses.push({ name: n.name, registry_ids: [], role: n.path });
  }
  plan.people = record.people.map((x) => ({ name: x.name, roles: [x.role], link: x.linked }));
  for (const s of p.steps.filter((x) => x.kind === "possible")) {
    const row = p.possible[s.id];
    if (d[s.id] === "yes" && row) {
      plan.confirmed.push(row.id);
      record.results.push(row);
    }
  }
  plan.results = d.results === "add" ? p.reportResults : [];
  record.sources = [...new Set(record.sources.map((x) => x.kind))].map((k) => SOURCE[k as SourceKind] ?? SOURCE.upload);
  return { record, plan };
}
