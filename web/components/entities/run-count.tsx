import { countParts, type RunCount } from "@/lib/run-words";

/** Runs and class results in a list row: under each other on a phone, so the name keeps its room, and on one line on a wider screen. */
export function RunCountText({ results, both }: { results: number | null | undefined; both?: RunCount | null }) {
  const [first, second] = countParts(results, both);
  if (!second) return first ?? null;
  return <><span className="block sm:inline">{first}</span><span className="hidden sm:inline"> · </span><span className="block sm:inline">{second}</span></>;
}
