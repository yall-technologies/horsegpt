import { cleanResult, type CogginsResult } from "./coggins-scan.ts";

/** A Coggins care record as far as its result goes: the day of the test and the result as it was saved. */
export type KeptCoggins = { id: string; date: string; result: string | null };

/** The record a paper's result goes into: one of the same test date, when none of them has a readable result yet. */
export function recordToFill(kept: readonly KeptCoggins[], paper: CogginsResult): string | null {
  if (!paper || kept.some((k) => cleanResult(k.result))) return null;
  return kept[0]?.id ?? null;
}

/** What the records of this test date say when the paper says something else. Empty when they agree or one of them is silent. */
export function recordSaysOther(kept: readonly KeptCoggins[], testDate: string | null, result: string | null): CogginsResult {
  const paper = cleanResult(result);
  const known = kept.filter((k) => k.date === testDate).map((k) => cleanResult(k.result)).filter(Boolean);
  return paper && !known.includes(paper) ? known[0] ?? "" : "";
}
