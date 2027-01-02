import { categoryOf } from "./due-rules.ts";
import { decidingCoggins, isPositive } from "./vaccines.ts";

// A positive Coggins takes the next routine test off the due lists: that date was written by an older negative. Pure, unit-tested in tests/unit/coggins-due.test.mjs.
export type CogginsTest = { horseId: string; on: string; result: unknown };
type Dated = { animalId: string | null; area: string; kind: string; title: string; sourceKind?: string | null };

/** The horses whose deciding Coggins is a positive. Give each horse's tests newest first. */
export function positiveHorses(tests: readonly CogginsTest[]): Set<string> {
  const ids = [...new Set(tests.map((t) => t.horseId))];
  return new Set(ids.filter((id) => isPositive(decidingCoggins(tests.filter((t) => t.horseId === id), (t) => t.on, (t) => t.result)?.result)));
}

/** The calendar without the Coggins dates a saved record wrote for those horses. A test somebody booked by hand stays. */
export const withoutOldCoggins = <T extends Dated>(items: T[], positive: ReadonlySet<string>): T[] =>
  items.filter((i) => !(i.animalId && positive.has(i.animalId) && i.sourceKind === "care_record" && categoryOf({ ...i, sourceKind: null }) === "coggins"));
