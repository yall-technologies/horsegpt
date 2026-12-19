import { checkEarnings } from "../check-earnings.ts";
import { divisionOf } from "../division-of.ts";
import { dollars } from "../dollars.ts";
import { earningsByYear } from "../earnings-by-year.ts";
import { type HorseRecordData, type PlacingRead, type ResultRow, yearOf } from "../extract-core-shared.ts";
import { isoDate } from "../iso-date.ts";
import { money } from "../money.ts";
import { normName } from "../norm-name.ts";
import { ordinal } from "../ordinal.ts";
import { personName } from "../person-name.ts";
import { sameResult } from "../same-result.ts";
import { shortDate } from "../short-date.ts";
import { titleCase } from "../title-case.ts";
import { plural, listNames } from "./words.ts";
import type { Scene } from "./scene.ts";
import type { Tally } from "./tally.ts";
import type { PersonTally } from "./person-tally.ts";
import { LIST } from "../../config/limits.ts";

// Step 5, report results: every placing, totals checked, rows already in our data matched instead of added.
export function addReportStep(s: Scene, t: Tally, x: { newPeople: PersonTally[] }) {
  const { ctx, report, reportName, reportIsDam, reportSrc } = s;
  const { steps, creates, duplicates } = t;
  const { newPeople } = x;
  let resultRows: ResultRow[] = [];
  let earnings: HorseRecordData["earnings"] = null;
  if (report && reportSrc) {
    const rp = report.read;
    const check = checkEarnings(rp);
    const theirResults = ctx.results.filter((r) => r.horse_name == null || normName(r.horse_name) === normName(reportName!));
    const dup = rp.placings.map((p) => theirResults.find((r) => sameResult(p, r)) ?? null);
    const dupCount = dup.filter(Boolean).length;
    const shows = new Set(rp.placings.map((p) => normName(p.show)));
    const newRiders = newPeople;
    const years = [...new Set(rp.placings.map((p) => yearOf(isoDate(p.date))).filter(Boolean))].sort();
    const span = years.length ? (years.length > 1 ? `from ${years[0]} to ${years[years.length - 1]}` : `in ${years[0]}`) : "";
    const examples = [...shows].slice(0, LIST.exampleShows).map((s) => s.toLowerCase().replace(/\b\w/g, (c) => c.toUpperCase()));
    const matchedNames = dup.filter(Boolean).map((r) => r!.event);
    steps.push({
      id: "results", kind: "results", title: reportIsDam ? "Dam's earnings" : `${reportName}'s earnings`, sources: [reportSrc],
      text: `**${reportName}** won **${dollars(check.sum)}** in ${plural(check.rows, "placing")} ${span}.${dupCount ? ` ${dupCount} of the checks are already in our results, so I'll match those instead of counting them twice.` : ""}${check.matches === false ? ` The report's printed total is ${dollars(check.printed!)}, which doesn't match the rows (${dollars(check.sum)}). I'll keep both and show the difference.` : ""}`,
      quote: check.printed != null ? { label: `${report.file.name}, totals`, text: `TOTAL EARNINGS FOR ${reportName}      ${money(check.printed)}` } : undefined,
      stats: [
        { n: String(check.rows - dupCount), text: `new results across ${plural(shows.size, "show")}${examples.length ? ` (${examples.join(", ")}...)` : ""}` },
        ...(dupCount ? [{ n: String(dupCount), text: `matched to results we already have: ${listNames([...new Set(matchedNames)])}` }] : []),
        ...(newRiders.length ? [{ n: String(newRiders.length), text: `new people: ${newRiders.map((p) => `${p.name} (${listNames([...new Set(p.reportRoles.map((r) => `${r.role}${r.years ? ` ${r.years.replace("-", " to ")}` : ""}`))])})`).join(", ")}` }] : []),
      ],
      rows: rp.placings.map((p, i) => ({
        date: shortDate(isoDate(p.date)), show: p.show, place: p.place ? `${ordinal(p.place)}${p.round ? ` ${p.round}` : ""}` : "UNKNOWN",
        money: p.money == null ? "UNKNOWN" : money(p.money), rider: p.rider ? personName(p.rider) : "UNKNOWN", dup: Boolean(dup[i]),
      })),
      answers: [{ id: "add", label: "Add all", primary: true }, { id: "skip", label: "Skip these" }],
      note: "Producers aren't printed on the report. I'll fill them in as I find them.",
    });
    creates.push({ strong: `${plural(shows.size, "show")}, ${plural(check.rows - dupCount, "result")}`, rest: `${reportIsDam ? "dam's" : `${reportName}'s`} ${reportSrc.label.replace(/^From /, "").replace(/ PDF$/, "")} record` });
    if (dupCount) duplicates.push({ strong: `${plural(dupCount, "check")} on both the report and our results`, rest: "counted once" });
    const best = rp.placings.reduce<PlacingRead | null>((b, p) => ((p.money ?? 0) > (b?.money ?? -1) ? p : b), null);
    earnings = {
      horse: reportName!, relation: reportIsDam ? "Dam" : "Horse", source: reportSrc, total: check.sum, placings: check.rows,
      years: years.length > 1 ? `${years[0]} to ${years[years.length - 1]}` : years[0] ?? "", reportDate: isoDate(rp.report_date),
      best: best && best.money ? `${dollars(best.money)} · ${best.place ? `${ordinal(best.place)}, ` : ""}${titleCase(best.show)} ${yearOf(isoDate(best.date)) ?? ""}`.trim() : null,
      rows: earningsByYear(rp.placings),
      note: dupCount ? `${plural(dupCount, "check")} (${listNames([...new Set(matchedNames)])}) also match results we already have and are counted once.` : null,
    };
    resultRows = rp.placings.map((p, i) => ({
      id: `report-${i}`, date: isoDate(p.date), event: titleCase(p.show), place: p.place, tie: p.tie, money: p.money,
      rider: p.rider ? personName(p.rider) : null, time: p.time, division: divisionOf(p), className: [p.round, p.code].filter(Boolean).join(" ") || null,
      source: reportSrc, status: "from-upload", note: dup[i] ? "Also in our results" : null,
    }));
  }
  return { resultRows, earnings };
}
