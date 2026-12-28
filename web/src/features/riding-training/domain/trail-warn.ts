import { distanceToLine, type LngLat } from "./local-xy.ts";

export type Report = { id: string; route_id: string | null; lat: number; lng: number; words: string[] };

/** The reports with a warning word that are on a route: filed for it, or close to its line. */
export function warningsFor<R extends Report>(route: { id: string; line: readonly LngLat[] }, reports: readonly R[], warnWords: ReadonlySet<string>, nearM: number): R[] {
  return reports.filter((r) => r.words.some((w) => warnWords.has(w)) && (r.route_id === route.id || distanceToLine([r.lng, r.lat], route.line) <= nearM));
}
