import { type ResultRow, SOURCE } from "../extract-core-shared.ts";
import { normName } from "../norm-name.ts";
import { ordinal } from "../ordinal.ts";
import { personName } from "../person-name.ts";
import { resultFromExisting } from "../result-from-existing.ts";
import { sameResult } from "../same-result.ts";
import { plural, yearSpan } from "./words.ts";
import type { Scene } from "./scene.ts";
import type { Tally } from "./tally.ts";

const CONFIDENCE = { subject: 0.7, other: 0.45 } as const;

// Later results we already hold for the report horse (or dam), and possible matches that are asked, never added on a guess.
export function laterResults(s: Scene, t: Tally, x: { resultRows: ResultRow[] }) {
  const { ctx, name, obj, dam, report, reportName } = s;
  const { steps, links } = t;
  const { resultRows } = x;
  // Later results for the report horse (or the dam) that we already hold: backload, each with its source.
  const backloadFor = reportName ?? dam?.name ?? null;
  const later: ResultRow[] = [];
  if (backloadFor) {
    const lastReport = resultRows.reduce<string | null>((m, r) => (r.date && (!m || r.date > m) ? r.date : m), null);
    for (const r of ctx.results) {
      if (!r.horse_name || normName(r.horse_name) !== normName(backloadFor)) continue;
      if (lastReport && r.date && r.date <= lastReport) continue;
      later.push(resultFromExisting(r));
    }
    if (later.length) links.push({ strong: plural(later.length, "later result"), rest: yearSpan(later) });
  }
  // Possible matches: rows in our data with the name but nothing else to confirm it. Asked, never added on a guess.
  const possible: Record<string, ResultRow> = {};
  for (const r of ctx.results) {
    if (r.has_pedigree) continue;
    const forSubject = r.horse_name && normName(r.horse_name) === normName(name);
    const riderOfReport = !r.horse_name && report && r.rider && report.read.placings.some((p) => p.rider && normName(personName(p.rider)) === normName(r.rider!));
    if (!forSubject && !riderOfReport) continue;
    if (riderOfReport && resultRows.some((x) => x.note && x.date === r.date)) continue;
    const conf = forSubject ? CONFIDENCE.subject : CONFIDENCE.other;
    if (forSubject) {
      possible[`possible-${r.id}`] = { ...resultFromExisting(r), source: SOURCE.registry, status: "confirmed" };
      steps.push({
        id: `possible-${r.id}`, kind: "possible", title: `One more: is this ${obj}?`, sources: [SOURCE.registry], confidence: conf,
        text: `A **${name}** placed ${r.place ? ordinal(r.place) : ""} at ${r.event}${r.place_name ? ` in ${r.place_name.replace(/,\s*[A-Z]{2}$/, "")}` : ""}${r.rider ? `, ridden by ${r.rider}` : ""}. The result doesn't list sire or dam.`,
        answers: [{ id: "yes", label: `Yes, that's ${obj}`, primary: true }, { id: "no", label: "No" }, { id: "unsure", label: "Not sure" }],
      });
    }
  }
  const unsureForReport = report ? ctx.results.filter((r) => !r.has_pedigree && !r.horse_name && r.rider
    && !report.read.placings.some((p) => sameResult(p, r))
    && report.read.placings.some((p) => p.rider && normName(personName(p.rider)) === normName(r.rider!))) : [];
  return { later, possible, unsureForReport };
}
