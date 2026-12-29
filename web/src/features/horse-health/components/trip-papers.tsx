import { todayIn } from "@/lib/care-dates";
import { getTz } from "@core/config/tz";
import { healthLists } from "../data/lists";
import { healthNumbers } from "../data/numbers";
import { papersFor } from "../data/papers";
import { checkPapers, type Trip } from "../domain/papers";
import { PaperLines } from "./paper-lines";
import { StateRules } from "./state-rules";

/** The papers check for a saved trip: one answer per horse, and what each state asks for. */
export async function tripPapers(animalIds: string[], trip: Trip) {
  const [read, lists, numbers, tz] = await Promise.all([papersFor(animalIds), healthLists(), healthNumbers(), getTz()]);
  return {
    failed: read.failed,
    lines: (id: string) => <PaperLines horseId={id} lines={checkPapers(read.byHorse.get(id) ?? {}, trip, lists.travelRules, numbers)} />,
    rules: trip.to.length ? <StateRules states={trip.to} rules={lists.travelRules} today={todayIn(tz)} staleDays={numbers.health_rule_stale_days} /> : null,
  };
}
