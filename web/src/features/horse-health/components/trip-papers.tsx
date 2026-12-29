import { todayIn } from "@/lib/care-dates";
import { getTz } from "@core/config/tz";
import { healthLists } from "../data/lists";
import { healthNumbers, type HealthNumbers } from "../data/numbers";
import { papersFor } from "../data/papers";
import type { HealthLists } from "../domain/lists";
import { checkPapers, type PaperLine, type PapersOnFile, type Trip } from "../domain/papers";
import { PaperLines } from "./paper-lines";
import { StateRules } from "./state-rules";

const NOT_CHECKED: PaperLine = { key: "states", label: "State rules", state: "check", words: "The state rules didn't load, so we didn't check this state's limits. Reload the page before you haul." };
/** What one horse's papers say for a trip. When the state rules didn't load it says so, and the horse is never just "Good". */
export const linesFor = (papers: PapersOnFile, trip: Trip, lists: Pick<HealthLists, "travelRules"> & { failed: boolean }, numbers: HealthNumbers): PaperLine[] =>
  [...checkPapers(papers, trip, lists.travelRules, numbers), ...(lists.failed && trip.to.length ? [NOT_CHECKED] : [])];

/** The papers check for a saved trip: one answer per horse, and what each state asks for. */
export async function tripPapers(animalIds: string[], trip: Trip) {
  const [read, lists, numbers, tz] = await Promise.all([papersFor(animalIds), healthLists(), healthNumbers(), getTz()]);
  return {
    failed: read.failed,
    lines: (id: string) => <PaperLines horseId={id} lines={linesFor(read.byHorse.get(id) ?? {}, trip, lists, numbers)} />,
    rules: trip.to.length && !lists.failed ? <StateRules states={trip.to} rules={lists.travelRules} today={todayIn(tz)} staleDays={numbers.health_rule_stale_days} /> : null,
  };
}
