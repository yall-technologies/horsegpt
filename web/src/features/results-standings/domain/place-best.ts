// The fastest runs of several shows together, each run once.
import { isTotal, placeNumber } from "./lines.ts";
import type { ShowLine } from "./event-depth.ts";

export function fastestOf<S, L extends ShowLine>(shows: { show: S; lines: L[] }[], most: number): { show: S; line: L }[] {
  const all = shows.flatMap(({ show, lines }) => lines.filter((l) => !isTotal(l) && placeNumber(l.place) !== null && (l.time_sec ?? 0) > 0).map((line) => ({ show, line })));
  all.sort((a, b) => a.line.time_sec! - b.line.time_sec!);
  const seen = new Set<string>();
  return all.filter(({ line: l }) => { const k = `${l.rider}|${l.horse}|${l.time_sec}`.toLowerCase(); return !seen.has(k) && Boolean(seen.add(k)); }).slice(0, most);
}
