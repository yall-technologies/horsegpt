// Everything the review steps share about one upload batch: the subject horse, its pedigree matches and the
// earnings report (if any). Read once, then passed to each step builder.
import { type Extraction, type Match, type MatchContext, v, yearOf } from "../extract-core-shared.ts";
import { isoDate } from "../iso-date.ts";
import { matchHorse } from "../match-horse.ts";
import { normName } from "../norm-name.ts";
import { sourceFor, pronouns } from "./words.ts";

export type Scene = ReturnType<typeof readScene>;

export function readScene(extractions: Extraction[], ctx: MatchContext, subjectE: Extraction) {
  const h = subjectE.read.horse;
  const name = v(h.name)!;
  const src = sourceFor(subjectE);
  const sex = v(h.sex);
  const { pron, obj } = pronouns(sex);
  const foalIso = isoDate(v(h.foal_date));
  const subjectMatch = matchHorse({ name, reg_no: v(h.reg_no), year: yearOf(foalIso) }, ctx);
  const regLabel = /AQHA/i.test(subjectE.read.document_title) ? "AQHA number" : "Registration number";
  const reg = v(h.reg_no);
  const colorSex = [v(h.color), sex?.toLowerCase()].filter(Boolean).join(" ");
  const order = (x: string) => x.replace(/S/g, "0").replace(/D/g, "1");
  const anc = [...subjectE.read.ancestors].sort((a, b) => a.path.length - b.path.length || order(a.path).localeCompare(order(b.path)));
  const pedMatches = new Map<string, Match>();
  for (const a of anc) pedMatches.set(a.path, matchHorse({ name: a.name, reg_no: a.reg_no, year: a.year }, ctx));
  const sire = anc.find((a) => a.path === "S");
  const dam = anc.find((a) => a.path === "D");
  const report = extractions.find((e) => e !== subjectE && e.read.document_kind === "earnings_report" && v(e.read.horse.name));
  const reportName = report ? v(report.read.horse.name)! : null;
  const reportIsDam = Boolean(dam && reportName && normName(reportName) === normName(dam.name));
  const reportSrc = report ? sourceFor(report) : null;
  return { extractions, ctx, subjectE, h, name, src, sex, pron, obj, foalIso, subjectMatch, regLabel, reg, colorSex, anc, pedMatches, sire, dam, report, reportName, reportIsDam, reportSrc };
}
